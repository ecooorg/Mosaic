declare const __APP_VERSION__: string | undefined;

/** Feature flags */
export const FEATURES = {
  voice: false,
  pwaInstall: false,
  offlineIndicator: false,
};

/** DRV-02: minimum time between two autosave writes to Drive (ms). Override with VITE_AUTOSAVE_MIN_INTERVAL_MS. */
const envInterval = Number((import.meta as any).env?.VITE_AUTOSAVE_MIN_INTERVAL_MS);
export const AUTOSAVE_MIN_INTERVAL_MS = Number.isFinite(envInterval) && envInterval >= 0 && (import.meta as any).env?.VITE_AUTOSAVE_MIN_INTERVAL_MS ? envInterval : 30000;

/** The root VERSION file is the only version source; Vite inserts it at build time. */
export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'development';
/** classic | builder — this tree is pipeline-first (IR → scaffold → ZIP). */
export const PRODUCT_LINE = 'builder';
export const SCHEMA_VERSION = 11;
