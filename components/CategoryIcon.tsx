'use client';

import { useEffect, useRef, useState } from 'react';
import type * as Three from 'three';

// 3D icon on a category card (public/icons-3d/cat-*.glb, built by blender/category-icons.py).
// Dark glossy shell + a lit part, both tinted by the home background color. Turns like a
// turntable while its card is hovered and finishes its turn on leave, same as the header icons
// (Icon3D.tsx). Renders only while something moves; idle costs nothing.
const SPEED = 0.05;      // radians per 60fps frame while hovered
const IDLE_SPEED = 0.012; // same, for the front card of the phone carousel: one turn in ~9s
const IDLE_FPS = 30;     // and at half the frame rate, to stay light
const EASE = 0.08;       // per-frame approach to the target angle
const TAU = Math.PI * 2;
const COLOR_EASE = 0.05; // same pace as the shader's color fade

type Stage = {
    THREE: typeof Three;
    renderer: Three.WebGLRenderer;
    camera: Three.PerspectiveCamera;
    environment: Three.Texture;
    halo: Three.Texture;
    load: (src: string) => Promise<Three.Group>;
};

// One WebGL context for all the icons, kept for the whole visit: browsers cap contexts, and the
// cards remount on every Back. Each icon copies its frame to its own 2D canvas.
let stage: Promise<Stage> | null = null;

function getStage(): Promise<Stage> {
    return stage ??= (async () => {
        const THREE = await import('three');
        const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
        const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
        renderer.toneMapping = THREE.NeutralToneMapping; // keeps the picked color pure (ACES washes red to pink)
        const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
        camera.position.z = 5.5;

        // Reflections: a black room with a few softboxes, so the dark shell gets crisp streaks.
        const room = new THREE.Scene();
        const softbox = (w: number, h: number, at: [number, number, number], power: number) => {
            const light = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
                new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(power), side: THREE.DoubleSide }));
            light.position.set(...at);
            light.lookAt(0, 0, 0);
            room.add(light);
        };
        softbox(5, 2, [-3, 5, 3], 9);
        softbox(1.2, 6, [6, 1, 2], 6);
        softbox(1, 6, [-6, 0, 1], 4);
        softbox(6, 2, [0, -5, 2], 4);
        softbox(3, 7, [-2.5, 1.5, 7], 0.6); // behind the camera: a sheen on faces that look at us
        softbox(1.2, 7, [2.5, 0, 7], 0.5);
        const pmrem = new THREE.PMREMGenerator(renderer);
        const environment = pmrem.fromScene(room, 0.03).texture;
        pmrem.dispose();

        // Soft round light behind each icon.
        const dot = document.createElement('canvas');
        dot.width = dot.height = 128;
        const dotCtx = dot.getContext('2d')!;
        const fade = dotCtx.createRadialGradient(64, 64, 0, 64, 64, 64);
        [[0, 1], [0.35, 0.45], [0.7, 0.1], [1, 0]].forEach(([at, a]) => fade.addColorStop(at, `rgba(255,255,255,${a})`));
        dotCtx.fillStyle = fade;
        dotCtx.fillRect(0, 0, 128, 128);
        const halo = new THREE.CanvasTexture(dot);

        const loader = new GLTFLoader();
        const models = new Map<string, Promise<Three.Group>>();
        const load = (src: string) => {
            if (!models.has(src)) models.set(src, loader.loadAsync(src).then(g => g.scene));
            return models.get(src)!;
        };
        return { THREE, renderer, camera, environment, halo, load };
    })();
}

export default function CategoryIcon({ name, color, className = '' }: { name: string; color: string; className?: string }) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const stillRef = useRef<HTMLImageElement>(null);
    const colorRef = useRef(color);
    const kickRef = useRef<() => void>(() => {});
    const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');

    useEffect(() => {
        colorRef.current = color;
        kickRef.current();
    }, [color]);

    useEffect(() => {
        const canvas = canvasRef.current;
        const still = stillRef.current;
        const card = canvas?.closest('button');
        const cards = card?.closest('nav');
        const ctx = canvas?.getContext('2d');
        if (!canvas || !still || !card || !cards || !ctx) return;
        let disposed = false;
        let cleanup = () => {};

        (async () => {
            const { THREE, renderer, camera, environment, halo, load } = await getStage();
            const source = await load(`/icons-3d/cat-${name}.glb`);
            if (disposed) return;

            const tint = new THREE.Color(colorRef.current);
            const target = new THREE.Color();
            const white = new THREE.Color(0xffffff);
            const body = new THREE.MeshPhysicalMaterial({ roughness: 0.3, metalness: 0.9, clearcoat: 1, clearcoatRoughness: 0.12 });
            const glow = new THREE.MeshPhysicalMaterial({ roughness: 0.22, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08 });
            // Light gathers at the edges, like in colored glass.
            glow.onBeforeCompile = shader => {
                shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
                    `#include <emissivemap_fragment>
                    totalEmissiveRadiance *= 0.35 + 2.6 * pow(1. - abs(dot(normalize(vViewPosition), normal)), 1.6);`);
            };
            const haloMaterial = new THREE.SpriteMaterial({ map: halo, opacity: 0.4, depthWrite: false });
            const model = source.clone(); // shares the geometry, which stays cached
            model.traverse(obj => {
                if (obj instanceof THREE.Mesh) obj.material = obj.material.name.startsWith('glow') ? glow : body;
            });
            const scene = new THREE.Scene();
            scene.environment = environment;
            const pivot = new THREE.Group();
            pivot.add(model);
            scene.add(pivot);
            const light = new THREE.Sprite(haloMaterial);
            light.position.z = -1.5;
            light.scale.setScalar(3.4);
            scene.add(light);
            // Colored edge light from behind, on both sides.
            const rims = [[-4, 1, -2], [4, -2, -1.5]].map(([x, y, z]) => {
                const rim = new THREE.DirectionalLight(0xffffff, 5);
                rim.position.set(x, y, z);
                scene.add(rim);
                return rim;
            });

            let angle = 0; // target turn
            let hovered = false;
            let idle = false; // front card of the phone carousel: turns slowly on its own
            let dirty = true; // drawn since the last picture

            const draw = () => {
                dirty = true;
                body.color.copy(tint).lerp(white, 0.45).multiplyScalar(0.3);
                glow.color.copy(tint).lerp(white, 0.06).multiplyScalar(0.8);
                glow.emissive.copy(tint).multiplyScalar(0.55);
                haloMaterial.color.copy(tint);
                rims.forEach(rim => rim.color.copy(tint).lerp(white, 0.1));
                const size = Math.round(canvas.clientWidth * Math.min(window.devicePixelRatio, 2));
                if (!size) return;
                if (canvas.width !== size) canvas.width = canvas.height = size;
                if (renderer.domElement.width !== size) renderer.setSize(size, size, false);
                renderer.render(scene, camera);
                ctx.clearRect(0, 0, size, size);
                ctx.drawImage(renderer.domElement, 0, 0);
            };

            // A picture of the icon, to stand in for the canvas while the page zooms (see onPick).
            const snap = () => {
                dirty = false;
                still.src = canvas.toDataURL();
                still.decode().catch(() => {}); // ready to paint before it's needed
            };

            const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            let frame = 0;
            let last = 0;
            const tick = (now: number) => {
                if (idle && !hovered && last && now - last < 1000 / IDLE_FPS - 2) {
                    frame = requestAnimationFrame(tick);
                    return;
                }
                // By elapsed time, so it lasts the same at any refresh rate.
                const frames = last ? Math.min((now - last) / (1000 / 60), 4) : 1;
                last = now;
                const step = reduced ? 1 : 1 - Math.pow(1 - EASE, frames);
                if (hovered || idle) angle += (hovered ? SPEED : IDLE_SPEED) * frames;
                pivot.rotation.y += (angle - pivot.rotation.y) * step;
                target.set(colorRef.current);
                tint.lerp(target, reduced ? 1 : 1 - Math.pow(1 - COLOR_EASE, frames));
                draw();
                const left = Math.abs(angle - pivot.rotation.y)
                    + Math.abs(target.r - tint.r) + Math.abs(target.g - tint.g) + Math.abs(target.b - tint.b);
                if (!hovered && !idle && left < 0.003) { frame = 0; last = 0; snap(); } else frame = requestAnimationFrame(tick);
            };
            const kick = () => { if (!frame) frame = requestAnimationFrame(tick); };
            kickRef.current = kick;

            const onEnter = (e: PointerEvent) => {
                if (reduced || e.pointerType === 'touch') return;
                hovered = true;
                kick();
            };
            const onFront = () => { // the phone carousel marks its front card with data-front
                const now = !reduced && 'front' in card.dataset;
                if (now === idle) return;
                idle = now;
                if (!idle) angle = Math.ceil(angle / TAU) * TAU;
                kick();
            };
            const onLeave = () => {
                hovered = false;
                if (!idle) angle = Math.ceil(angle / TAU) * TAU; // finish the turn, face front
                kick();
            };
            // Picking any card starts the zoom into it. Live canvases make that zoom stutter (each is
            // its own GPU layer, rescaled every frame), so freeze and show the picture instead. Taken
            // on press, so it's ready by the click; leaving the card without clicking resumes the turn.
            const freeze = () => {
                if (!frame) return;
                cancelAnimationFrame(frame);
                frame = last = 0;
                if (dirty) snap();
            };
            const onPick = () => {
                card.removeEventListener('pointerenter', onEnter);
                card.removeEventListener('pointerleave', onLeave);
                freeze();
                still.style.display = '';
                canvas.style.display = 'none';
            };
            cards.addEventListener('pointerdown', freeze);
            cards.addEventListener('click', onPick);
            card.addEventListener('front', onFront);
            card.addEventListener('pointerenter', onEnter);
            card.addEventListener('pointerleave', onLeave);
            const resize = new ResizeObserver(kick); // the card changes size at the sm breakpoint
            resize.observe(canvas);

            draw();
            snap();
            onFront();
            setState('ready');

            cleanup = () => {
                cancelAnimationFrame(frame);
                kickRef.current = () => {};
                cards.removeEventListener('pointerdown', freeze);
                cards.removeEventListener('click', onPick);
                card.removeEventListener('front', onFront);
                card.removeEventListener('pointerenter', onEnter);
                card.removeEventListener('pointerleave', onLeave);
                resize.disconnect();
                body.dispose();
                glow.dispose();
                haloMaterial.dispose();
            };
        })().catch(() => { if (!disposed) setState('failed'); }); // no WebGL or no model: the label stands alone

        return () => { disposed = true; cleanup(); };
    }, [name]);

    if (state === 'failed') return null;
    return (
        <span aria-hidden className={`relative block ${state === 'ready' ? 'opacity-100' : 'opacity-0'} ${className}`}>
            <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
            <img ref={stillRef} alt="" style={{ display: 'none' }} className="absolute inset-0 h-full w-full" />
        </span>
    );
}
