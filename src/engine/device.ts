/** Device detection used to pick touch controls and sensible default graphics. */
const nav = typeof navigator === 'undefined' ? ({ userAgent: '', platform: '', maxTouchPoints: 0 } as Navigator) : navigator;
export const isIOS = /iPad|iPhone|iPod/.test(nav.userAgent) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
export const isCoarse = typeof window !== 'undefined' && (('ontouchstart' in window && window.matchMedia?.('(pointer: coarse)').matches) || (isIOS && nav.maxTouchPoints > 0));
export const isMobile = isCoarse && (isIOS || /Android|Mobi/i.test(nav.userAgent) || (typeof screen !== 'undefined' && Math.min(screen.width, screen.height) < 820));
export const isStandalone = typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || (nav as Navigator & { standalone?: boolean }).standalone === true);
