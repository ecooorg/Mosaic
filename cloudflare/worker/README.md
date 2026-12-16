# Mosaic Cloudflare Worker

This is the isolated Cloudflare API staging scaffold. It is deliberately not wired to production traffic.

- `GET /health` is the only implemented HTTP route.
- All product API routes return 501 until authentication, authorization, repositories and workspace handlers are implemented.
- Queue messages are validated and retried; they are not marked successful without a real handler.
- No secrets, OAuth credentials, provider keys or user data belong in this directory.
- The production BiForge Worker named `biforge` and the existing `aether-chat-api` Worker are not modified by this scaffold.

The authoritative infrastructure resource IDs and owner setup steps are in `docs/CLOUDFLARE_GITHUB_ARCHITECTURE.md`.
