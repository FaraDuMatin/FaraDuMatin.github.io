'use client';

import { useRef } from 'react';
import { categories, type Category } from '@/lib/projects';
import { useLanguage } from '@/lib/LanguageContext';
import { useDepthCarousel } from '@/lib/useDepthCarousel';
import { useScramble } from '@/lib/useScramble';
import { FluidFrame, fluidClip } from '@/components/IslandFrames';
import CategoryIcon from '@/components/CategoryIcon';

// null = no island picked yet, so no projects shown.
export type Selection = Category | 'all' | null;

interface ProjectFilterProps {
    active: Selection;
    color: string; // home background color; tints the 3D icons
    // from: the clicked island's screen rect, for the zoom transition.
    onChange: (selection: Selection, from?: DOMRect, label?: string) => void;
}

// Fighting-game select screen: tall panels side by side, the hovered one opens up (.select-row in
// globals.css). On phones, a swipeable depth carousel that starts on "All".
export default function ProjectFilter({ active, color, onChange }: ProjectFilterProps) {
    const { t } = useLanguage();
    const [a, b, c, d] = categories;
    const options = [a, b, 'all', c, d] as const;
    const nav = useRef<HTMLElement>(null);
    const front = useDepthCarousel(nav, options.indexOf('all'));

    return (
        <>
        <nav ref={nav} aria-label={t.filters.label}
            className="select-row relative mt-12 sm:mt-14 flex h-[22rem] sm:h-[23rem] gap-2 max-sm:-mx-6 max-sm:touch-pan-y max-sm:select-none max-sm:overflow-x-clip max-sm:[perspective:900px]">
            {options.map(value => {
                const label = value === 'all' ? t.filters.all : t.filters.categories[value];
                return (
                    <Island key={value} value={value} label={label} big={value === 'all'} color={color} isActive={active === value}
                        onClick={e => onChange(active === value ? null : value, e.currentTarget.getBoundingClientRect(), label)} />
                );
            })}
        </nav>
        {/* Phones: which card is in front. */}
        <div aria-hidden className="mt-8 flex justify-center gap-3 sm:hidden">
            {options.map((value, i) => (
                <span key={value} className={`size-1.5 rotate-45 transition-all duration-300 ${i === front ? 'scale-150 bg-white shadow-[0_0_8px_rgba(255,255,255,0.8)]' : 'bg-white/30'}`} />
            ))}
        </div>
        </>
    );
}

interface IslandProps {
    value: string;
    label: string;
    big: boolean;
    color: string;
    isActive: boolean;
    onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
}

// Card tilt toward the mouse (React Bits' Tilted Card idea, in plain CSS): the button stays
// still and catches the mouse, only its content tilts, so the edges don't flicker.
const TILT = 9; // degrees with the mouse at the card's edge
const tilt = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'touch') return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    const style = e.currentTarget.style;
    style.setProperty('--tilt-x', `${(1 - y * 2) * TILT}deg`);
    style.setProperty('--tilt-y', `${(x * 2 - 1) * TILT}deg`);
    style.setProperty('--glare-x', `${x * 100}%`);
    style.setProperty('--glare-y', `${y * 100}%`);
};
const untilt = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.style.setProperty('--tilt-x', '0deg');
    e.currentTarget.style.setProperty('--tilt-y', '0deg');
};

const glow = '[text-shadow:0_0_12px_rgba(255,255,255,0.5)]';

function Island({ value, label, big, color, isActive, onClick }: IslandProps) {
    const [glyphs, scramble] = useScramble(label);
    const size = big ? 'text-xl tracking-[0.2em]'
        : label.length > 6 ? 'text-lg sm:text-sm tracking-[0.08em]' : 'text-xl sm:text-base tracking-[0.15em]';
    return (
        <button type="button" aria-pressed={isActive} aria-label={label} onClick={onClick} data-sound="hover" data-island={value}
            onMouseEnter={scramble} onFocus={scramble} onPointerMove={tilt} onPointerLeave={untilt}
            className={`max-sm:absolute max-sm:inset-y-0 max-sm:left-1/2 max-sm:-ml-32 max-sm:w-64 sm:relative group [perspective:700px] font-[family-name:var(--font-hud)] transition-colors focus-visible:text-white focus-visible:outline-none ${isActive
                ? 'text-white'
                : 'text-zinc-300 hover:text-white'}`}>
            <span className="tilt-card absolute inset-0 flex flex-col items-center justify-center">
            {/* Frosted panel so the label reads over the shader. */}
            <span aria-hidden style={{ clipPath: fluidClip }}
                className="absolute inset-0 bg-black/30 max-sm:bg-zinc-950/95 transition-colors sm:group-hover:bg-black/40 sm:group-focus-visible:bg-black/40" />
            <span aria-hidden style={{ clipPath: fluidClip }}
                className="tilt-glare absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
            <FluidFrame />
            <CategoryIcon name={value.toLowerCase().replace(/ /g, '-')} color={color}
                className={`tilt-icon size-44 sm:size-40`} />
            <span aria-hidden style={{ opacity: 'var(--name, 1)' }} className={`relative font-semibold uppercase whitespace-pre ${size} ${glow} text-white`}>
                {glyphs.map((g, i) => <span key={i} style={{ opacity: g.opacity }}>{g.ch}</span>)}
            </span>
            </span>
        </button>
    );
}
