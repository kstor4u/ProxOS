# Security checklist

This project manages virtualization infrastructure. Do not expose it to untrusted networks until the following controls are implemented and reviewed.

- [x] User authentication and session management (initial implementation; further hardening and tests remain)
- [x] Minimal setup-status endpoint with no-store response; bootstrap UI shown only before first account creation and when explicitly enabled
- [x] Database-backed administrator authorization for user management and Proxmox mutations
- [x] Socket.IO session authentication, strict frontend Origin check, and per-user rooms
- [ ] Role-based authorization for every sensitive endpoint
- [ ] CSRF protection if cookie-based sessions are used
- [ ] Strict CORS allowlist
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

The current scaffold does not yet implement all security controls in full.
