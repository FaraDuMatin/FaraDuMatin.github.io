'use client';

import { useEffect, useLayoutEffect, useState, type RefObject } from 'react';
import { oncePerFrame } from './oncePerFrame';

// Phones only: turns a nav's buttons into a swipeable depth carousel (React Bits' Depth Carousel
// idea, without its animation library). One card in front, the rest step back on both sides, looping.
// Tap the front card to open it, a side card to bring it forward.
const SPREAD = 92;   // px sideways per step
const DEPTH = 170;   // px backwards per step
const TURN = 24;     // degrees per step
const DRAG = 150;    // px of swipe per card
const EASE = 0.16;   // per-frame approach to the target card

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

// Kept across remounts, so Back returns to the card that was opened.
let last: number | null = null;

export function useDepthCarousel(nav: RefObject<HTMLElement>, initial: number) {
    const [front, setFront] = useState(initial);

    useIsoLayoutEffect(() => {
        const el = nav.current;
        if (!el) return;
        const phone = window.matchMedia('(max-width: 639px)');
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const cards = Array.from(el.querySelectorAll<HTMLElement>(':scope > button'));
        const n = cards.length;
        const wrap = (i: number) => ((i % n) + n) % n;
        let pos = last ?? initial; // grows past n while looping; wrap() gives the card
        let target = pos;
        let frame = 0, time = 0;
        setFront(wrap(pos));

        const place = () => cards.forEach((card, i) => {
            if (!phone.matches) { card.style.transform = card.style.opacity = card.style.zIndex = ''; card.style.removeProperty('--name'); return; }
            const d = wrap(i - pos + n / 2) - n / 2; // signed distance from the front
            const a = Math.abs(d);
            card.style.transform = `translateX(${d * SPREAD}px) translateZ(${-a * DEPTH}px) rotateY(${-d * TURN}deg)`;
            card.style.opacity = String(Math.max(0, a < 2 ? 1 - a * 0.3 : 0.4 - (a - 2) * 0.8)); // gone where it loops around
            card.style.zIndex = String(10 - Math.round(a * 2));
            card.style.setProperty('--name', String(Math.max(0, 1 - a * 1.8))); // only the front card shows its name
        });
        // Tells the cards which one is in front; its icon turns slowly (CategoryIcon).
        const mark = (front: number) => cards.forEach((card, i) => {
            card.toggleAttribute('data-front', phone.matches && i === front);
            card.dispatchEvent(new Event('front'));
        });
        const tick = (now: number) => {
            const frames = time ? Math.min((now - time) / (1000 / 60), 4) : 1;
            time = now;
            pos += (target - pos) * (reduced ? 1 : 1 - Math.pow(1 - EASE, frames));
            const done = Math.abs(target - pos) < 0.002;
            if (done) pos = target;
            place();
            frame = done ? 0 : requestAnimationFrame(tick);
            if (done) time = 0;
        };
        const go = (to: number) => {
            target = to;
            last = wrap(to);
            setFront(last);
            mark(last);
            if (!frame) frame = requestAnimationFrame(tick);
        };

        let drag: { x: number; pos: number; moved: boolean; lastX: number; lastT: number; speed: number } | null = null;
        let swiped = false; // the click after a swipe isn't a tap
        const onDown = (e: PointerEvent) => {
            if (!phone.matches || !e.isPrimary) return;
            swiped = false;
            drag = { x: e.clientX, pos, moved: false, lastX: e.clientX, lastT: e.timeStamp, speed: 0 };
        };
        const onMove = (e: PointerEvent) => {
            if (!drag || !e.isPrimary) return;
            const dx = e.clientX - drag.x;
            if (!drag.moved) {
                if (Math.abs(dx) < 8) return;
                drag.moved = swiped = true;
                el.setPointerCapture(e.pointerId);
                cancelAnimationFrame(frame);
                frame = time = 0;
            }
            const dt = e.timeStamp - drag.lastT;
            if (dt > 0) drag.speed = (e.clientX - drag.lastX) / dt;
            drag.lastX = e.clientX;
            drag.lastT = e.timeStamp;
            pos = drag.pos - dx / DRAG;
            place();
        };
        const onUp = () => {
            if (!drag) return;
            const { moved, speed, pos: from } = drag;
            drag = null;
            if (!moved) return;
            // A flick moves at least one card, whatever the distance.
            const flick = Math.abs(speed) > 0.35 ? -Math.sign(speed) : 0;
            const nearest = Math.round(pos);
            go(flick && nearest === Math.round(from) ? nearest + flick : nearest);
        };
        // Capture phase: a swipe or a side-card tap must not reach the card's own click (it opens).
        const onClick = (e: MouseEvent) => {
            if (!phone.matches) return;
            const i = cards.findIndex(c => c.contains(e.target as Node));
            if (i >= 0 && i === wrap(Math.round(target)) && !swiped) return;
            e.stopPropagation();
            e.preventDefault();
            if (i >= 0 && !swiped) go(target + wrap(i - target + (n - 1) / 2) - (n - 1) / 2);
            swiped = false;
        };
        const onFocus = (e: FocusEvent) => { // keyboard: bring the focused card forward
            const i = cards.indexOf(e.target as HTMLElement);
            if (phone.matches && i >= 0 && cards[i].matches(':focus-visible')) go(target + wrap(i - target + (n - 1) / 2) - (n - 1) / 2);
        };

        const onResize = oncePerFrame(() => { place(); mark(wrap(Math.round(target))); });
        el.addEventListener('pointerdown', onDown);
        el.addEventListener('pointermove', onMove);
        el.addEventListener('pointerup', onUp);
        el.addEventListener('pointercancel', onUp);
        el.addEventListener('click', onClick, true);
        el.addEventListener('focusin', onFocus);
        window.addEventListener('resize', onResize);
        place();
        mark(wrap(target));

        return () => {
            cancelAnimationFrame(frame);
            onResize.cancel();
            el.removeEventListener('pointerdown', onDown);
            el.removeEventListener('pointermove', onMove);
            el.removeEventListener('pointerup', onUp);
            el.removeEventListener('pointercancel', onUp);
            el.removeEventListener('click', onClick, true);
            el.removeEventListener('focusin', onFocus);
            window.removeEventListener('resize', onResize);
        };
    }, [nav, initial]);

    return front;
}
