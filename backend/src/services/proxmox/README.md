# Proxmox integration

The Proxmox API client will live here.

Security requirements before implementation:
- Backend-only outbound connections; never expose tokens to the browser.
- Validate and normalize server URLs.
- Use dedicated least-privilege API tokens.
- Define explicit request timeouts and TLS verification.
- Never disable certificate validation as a default workaround.
- Allowlist supported operations and audit state-changing requests.
