# Security checklist

This project manages virtualization infrastructure. Do not expose it to untrusted networks until the following controls are implemented and reviewed.

- [ ] User authentication and session management
- [ ] Role-based authorization for every sensitive endpoint
- [ ] CSRF protection if cookie-based sessions are used
- [ ] Strict CORS allowlist
- [ ] Proxmox API tokens stored encrypted at rest
- [ ] Encryption key stored outside MongoDB and outside source control
- [ ] TLS certificate validation enabled for Proxmox connections
- [ ] Least-privilege Proxmox permissions
- [ ] Rate limits and request size limits
- [ ] Audit events for privileged operations
- [ ] Explicit confirmation for destructive or disruptive actions
- [ ] Backups and tested recovery procedure
- [ ] Production container and network hardening

The current scaffold does not yet implement these controls in full.
