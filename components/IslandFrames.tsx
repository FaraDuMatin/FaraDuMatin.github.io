// HUD-style card frame (Animus / FUI): Igloo-style corner brackets around a cut-corner panel.
// Drawn in currentColor so the card sets the color per state. Brackets open outward on hover.
const slide = 'transition-transform duration-300 ease-out';

// Works at any size, including while the card resizes: fixed corners, stretchy edges.
// fluidClip is the panel's shape, for the frosted backdrop behind it.
export const fluidClip = 'polygon(24px 10px, calc(100% - 24px) 10px, calc(100% - 10px) 24px, calc(100% - 10px) calc(100% - 24px), calc(100% - 24px) calc(100% - 10px), 24px calc(100% - 10px), 10px calc(100% - 24px), 10px 24px)';

export function FluidFrame() {
    const edge = 'absolute bg-current opacity-60 shadow-[0_0_6px_rgba(255,255,255,0.35)]';
    return (
        <span aria-hidden className="absolute inset-0">
            <span className={`${edge} inset-x-6 top-2.5 h-px`} />
            <span className={`${edge} inset-x-6 bottom-2.5 h-px`} />
            <span className={`${edge} inset-y-6 left-2.5 w-px`} />
            <span className={`${edge} inset-y-6 right-2.5 w-px`} />
            {['left-0 top-0', 'right-0 top-0 -scale-x-100', 'bottom-0 left-0 -scale-y-100', 'bottom-0 right-0 -scale-100'].map(corner => (
                <span key={corner} className={`absolute size-6 ${corner}`}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" className="absolute inset-0 overflow-visible">
                        <path d="M 10.5,24 L 24,10.5" strokeWidth={1.2} opacity={0.6} />
                        <path d="M 1,16 V 1 H 16" strokeWidth={2} className={`${slide} group-hover:-translate-x-[3px] group-hover:-translate-y-[3px]`} />
                    </svg>
                </span>
            ))}
        </span>
    );
}
