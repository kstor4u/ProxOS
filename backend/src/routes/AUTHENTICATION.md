# ProxOS authentication setup

1. Copy `.env.example` to `.env` and set a unique `SESSION_SECRET` (for example, `openssl rand -base64 48`). Set `PROXOS_ENCRYPTION_KEY` with a separate `openssl rand -base64 32` value.
2. Start the backend with MongoDB available.
3. Temporarily set `BOOTSTRAP_ADMIN_ENABLED=true` and send one request to `POST /api/auth/bootstrap` with JSON `{ "email": "admin@example.invalid", "password": "a-long-unique-password" }`. Passwords must contain at least 12 characters. The response sets the HttpOnly session cookie.
4. Immediately set `BOOTSTRAP_ADMIN_ENABLED=false` and restart the backend.
5. Use `POST /api/auth/login`, `GET /api/auth/me`, and `POST /api/auth/logout`. Browser requests must include credentials.
6. Set `PROXMOX_TEST_ENDPOINT_ENABLED=true` only when the instance is protected and reachable exclusively over trusted HTTPS. The endpoint also requires an authenticated session.

Sessions are stored in MongoDB. Cookies are HttpOnly and SameSite=Strict; production cookies require HTTPS. Passwords are hashed using Argon2id. Never expose the backend directly to the public internet before configuring HTTPS, a strong session secret, backups, firewall rules, and a trusted frontend origin.

The bootstrap endpoint must be disabled after first use. The initial implementation checks that no user exists before creating the first admin; do not expose bootstrap publicly during setup. Multi-admin management and recovery flows are not implemented yet.
