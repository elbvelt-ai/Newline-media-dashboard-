// Background served from our own /public folder (no third-party CDN dependency).
// Next does not prefix plain <img src> with basePath, so we add it here.
const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "/dashboard";
export const BACKGROUND = `${BASE}/bg.jpg`;
export const LOGO = `${BASE}/logo.png`;
