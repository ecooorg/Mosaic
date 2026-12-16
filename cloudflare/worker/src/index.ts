// The deployable Worker entrypoint is ../worker.js and is uploaded directly through Cloudflare's API.
// Keep this TypeScript shim in the typecheck project so the application CI validates the Worker package boundary.
// @ts-ignore -- JavaScript entrypoint is intentionally uploaded as-is; Cloudflare provides its runtime types.
import worker from "../worker.js";
export default worker;
