# Security checklist

This project manages virtualization infrastructure. The MVP includes the controls marked complete below, but a production deployment still requires the remaining operational controls and a security review.

- [x] User authentication and session management (initial implementation; further hardening and tests remain)
- [x] Minimal setup-status endpoint with no-store response; bootstrap UI shown only before first account creation and when explicitly enabled
- [x] Database-backed administrator authorization for user management and Proxmox mutations
- [x] Socket.IO session authentication, strict frontend Origin check, and per-user rooms
- [ ] Role-based authorization for every sensitive endpoint
- [x] CSRF protection for cookie-based sessions: exact `Origin`, required `X-ProxOS-Request: 1` custom header, and rejection of `Sec-Fetch-Site: cross-site`
- [x] Strict CORS allowlist for the configured `FRONTEND_ORIGIN`
- [x] Proxmox target allowlist: IPv4 literals, explicit CIDRs, port 8006, reserved-range rejection, and no DNS resolution
- [ ] Proxmox API tokens stored encrypted at rest
- [ ] Encryption key stored outside MongoDB and outside source control
- [ ] TLS certificate validation enabled for Proxmox connections
- [ ] Least-privilege Proxmox permissions
- [ ] Rate limits and request size limits
- [x] Audit events for successful logins/logouts, user administration, and Proxmox server operations
- [ ] Explicit confirmation for destructive or disruptive actions
- [ ] Backups and tested recovery procedure
- [ ] Production container and network hardening

## Proxmox destination policy

Set `PROXMOX_ALLOWED_CIDRS` in the backend environment to a comma-separated list of the exact IPv4 networks that contain authorized Proxmox hosts, for example `192.168.1.0/24`. Use the narrowest possible subnet, ideally a dedicated management VLAN or a single-host `/32` range.

Only HTTPS URLs with an explicit port `8006` and an IPv4 literal are accepted. DNS names and IPv6 are intentionally unsupported in this first hardened implementation. Loopback, link-local, carrier-grade NAT, documentation, benchmarking, multicast, and reserved IPv4 ranges are rejected even if a broad CIDR is configured. HTTP redirects are not followed.

This reduces DNS rebinding and arbitrary destination risks, but it is not a substitute for network segmentation: firewall rules should also restrict the backend container so it can reach only the intended Proxmox management addresses and required infrastructure services.

The initial administrator is protected by a MongoDB unique partial index on `isInitialAdmin: true`. The bootstrap route waits for the index to initialize before accepting requests; concurrent attempts can produce at most one initial admin. New users default to the non-privileged `user` role.

## Browser request protection\n\nThe API uses an HttpOnly session cookie with `SameSite=Strict`. Every state-changing request (`POST`, `PUT`, `PATCH`, `DELETE`) must include the exact configured `Origin` and the non-simple `X-ProxOS-Request: 1` header. Requests identified by Fetch Metadata as `Sec-Fetch-Site: cross-site` are rejected. The frontend Axios client supplies the custom header; browsers must preflight it, and CORS grants credentials only to `FRONTEND_ORIGIN`. Safe `GET`, `HEAD`, and `OPTIONS` requests do not require these mutation signals.\n\nThis is layered CSRF protection, not a replacement for XSS prevention: a script executing in the trusted frontend origin can make authenticated requests. Keep dependencies patched, avoid unsafe HTML rendering, and deploy the frontend and API only over HTTPS.
