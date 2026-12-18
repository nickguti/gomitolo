// Icone disegnate per Gomitolo (tratto morbido, colore dal CSS con currentColor).

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

export const IconRing = () => (
  <svg viewBox="0 0 64 64" aria-hidden>
    <path {...S} d="M32 32m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0M32 32m-11 0a11 11 0 1 0 22 0a11 11 0 1 0-22 0M32 32m-18 0a18 18 0 1 0 36 0a18 18 0 1 0-36 0" />
    <path {...S} d="M32 14c8 0 14 4 16 9" strokeWidth={3} />
  </svg>
);
export const IconChain = () => (
  <svg viewBox="0 0 64 64" aria-hidden>
    {[10, 22, 34, 46].map((x) => <ellipse key={x} {...S} cx={x + 4} cy={32} rx={6.5} ry={4.5} />)}
  </svg>
);
export const IconOval = () => (
  <svg viewBox="0 0 64 64" aria-hidden>
    <path {...S} d="M20 32h24" strokeWidth={3} />
    <rect {...S} x="12" y="24" width="40" height="16" rx="8" />
    <rect {...S} x="5" y="17" width="54" height="30" rx="15" />
  </svg>
);
export const IconTemplate = () => (
  <svg viewBox="0 0 64 64" aria-hidden>
    <circle {...S} cx="18" cy="38" r="10" />
    <path {...S} d="M34 22h14v26H34zM34 22c0-3 14-3 14 0" />
    <ellipse {...S} cx="18" cy="18" rx="10" ry="3.5" />
  </svg>
);
export const IconSphere = () => (
  <svg viewBox="0 0 64 64" aria-hidden><circle {...S} cx="32" cy="32" r="20" /><path {...S} d="M12 32c6 6 34 6 40 0" /></svg>
);
export const IconCylinder = () => (
  <svg viewBox="0 0 64 64" aria-hidden><ellipse {...S} cx="32" cy="16" rx="14" ry="5" /><path {...S} d="M18 16v32c0 7 28 7 28 0V16" /></svg>
);
export const IconDisc = () => (
  <svg viewBox="0 0 64 64" aria-hidden><ellipse {...S} cx="32" cy="34" rx="22" ry="9" /><ellipse {...S} cx="32" cy="34" rx="11" ry="4.5" /></svg>
);
export const IconEye = ({ off }: { off?: boolean }) => (
  <svg viewBox="0 0 24 24" aria-hidden>
    <path {...S} strokeWidth={1.8} d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12z" />
    <circle {...S} strokeWidth={1.8} cx="12" cy="12" r="2.8" />
    {off && <path {...S} strokeWidth={1.8} d="M4 4l16 16" />}
  </svg>
);
export const IconUndo = () => (
  <svg viewBox="0 0 24 24" aria-hidden><path {...S} strokeWidth={2} d="M9 7L4 12l5 5M4 12h10a6 6 0 0 1 0 12h-2" transform="translate(0 -3)" /></svg>
);
export const IconRedo = () => (
  <svg viewBox="0 0 24 24" aria-hidden><path {...S} strokeWidth={2} d="M15 7l5 5-5 5M20 12H10a6 6 0 0 0 0 12h2" transform="translate(0 -3)" /></svg>
);
export const IconGear = () => (
  <svg viewBox="0 0 24 24" aria-hidden>
    <circle {...S} strokeWidth={1.8} cx="12" cy="12" r="3" />
    <path {...S} strokeWidth={1.8} d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" />
  </svg>
);
export const IconPanel = ({ open }: { open: boolean }) => (
  <svg viewBox="0 0 24 24" aria-hidden>
    <rect {...S} strokeWidth={1.8} x="3" y="4" width="18" height="16" rx="3" />
    <path {...S} strokeWidth={1.8} d="M9 4v16" />
    <path {...S} strokeWidth={1.8} d={open ? 'M15 10l-2 2 2 2' : 'M13 10l2 2-2 2'} />
  </svg>
);
export const IconTrash = () => (
  <svg viewBox="0 0 24 24" aria-hidden><path {...S} strokeWidth={1.8} d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
);
export const Logo = () => <img src="/favicon.svg" alt="" className="logo" />;
export const IconPalette = () => (
  <svg viewBox="0 0 24 24" aria-hidden>
    <path {...S} strokeWidth={1.8} d="M12 3a9 9 0 1 0 0 18c1.4 0 2-1 2-2s-.8-1.6-.8-2.6c0-1.2 1-2 2.2-2H17a4 4 0 0 0 4-4c0-4.1-4-7.4-9-7.4z" />
    <circle cx="7.5" cy="11" r="1.3" fill="currentColor" /><circle cx="10" cy="7" r="1.3" fill="currentColor" />
    <circle cx="14.5" cy="7" r="1.3" fill="currentColor" />
  </svg>
);
export const IconHome = () => (
  <svg viewBox="0 0 24 24" aria-hidden>
    <rect {...S} strokeWidth={1.8} x="3.5" y="3.5" width="7" height="7" rx="2" /><rect {...S} strokeWidth={1.8} x="13.5" y="3.5" width="7" height="7" rx="2" />
    <rect {...S} strokeWidth={1.8} x="3.5" y="13.5" width="7" height="7" rx="2" /><rect {...S} strokeWidth={1.8} x="13.5" y="13.5" width="7" height="7" rx="2" />
  </svg>
);
export const IconShare = () => (
  <svg viewBox="0 0 24 24" aria-hidden>
    <path {...S} strokeWidth={1.8} d="M12 3v12M7.5 7.5 12 3l4.5 4.5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
  </svg>
);
export const IconCopy = () => (
  <svg viewBox="0 0 24 24" aria-hidden><rect {...S} strokeWidth={1.8} x="8" y="8" width="12" height="12" rx="2.5" /><path {...S} strokeWidth={1.8} d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></svg>
);
export const IconImport = () => (
  <svg viewBox="0 0 24 24" aria-hidden><path {...S} strokeWidth={1.8} d="M12 3v12M7.5 10.5 12 15l4.5-4.5M5 17v2a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2" /></svg>
);
export const IconPdf = () => (
  <svg viewBox="0 0 24 24" aria-hidden><path {...S} strokeWidth={1.8} d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z M14 3v5h5 M8.5 13h7M8.5 16.5h5" /></svg>
);
export const IconImage = () => (
  <svg viewBox="0 0 24 24" aria-hidden><rect {...S} strokeWidth={1.8} x="3.5" y="4.5" width="17" height="15" rx="2.5" /><circle {...S} strokeWidth={1.8} cx="9" cy="10" r="1.8" /><path {...S} strokeWidth={1.8} d="M4 17l5-4.5 4 3.5 3-2.5 4 3.5" /></svg>
);
export const IconFile = () => (
  <svg viewBox="0 0 24 24" aria-hidden><path {...S} strokeWidth={1.8} d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z M14 3v5h5 M9.5 13.5 8 15l1.5 1.5M14.5 13.5 16 15l-1.5 1.5" /></svg>
);
