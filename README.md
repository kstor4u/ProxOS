# ProxOS

ProxOS is an independent web application for managing Proxmox VE through its API, with a clear, approachable interface for homelabs.

> **Early development:** this repository contains an initial scaffold, not a production-ready management system.

## Stack

- Frontend: Vue 3, TypeScript, Vite, Pinia, Vue Router, PrimeVue
- Backend: Node.js, TypeScript, Express, Socket.IO, Zod
- Database: MongoDB and Mongoose
- Tests: Vitest
- Deployment: Docker Compose and Nginx

## Layout

- `frontend/` — Vue application
- `backend/` — API and Proxmox integration
- `deployment/` — local container orchestration and reverse proxy
- `docs/` — architecture and security notes

## Development

Requirements: Node.js 20+, npm 10+, Docker with the Compose plugin.

Install dependencies in each application:

```bash
cd frontend && npm install
cd ../backend && npm install
```

Copy each `.env.example` to `.env` and configure local values. Never commit secrets or production environment files.

Run the frontend and backend in separate terminals using `npm run dev` in their respective directories.

## Security principles

- The browser must never connect directly to Proxmox or receive Proxmox API tokens.
- Use dedicated, least-privilege Proxmox API tokens.
- Encrypt stored credentials at rest; keep encryption keys outside the database.
- Validate inputs, authorize every infrastructure action, and record an audit trail.
- Require explicit confirmation for disruptive operations.
- Use HTTPS and restrict network access before exposing the service.

## Status

Initial repository scaffold. Proxmox connectivity, authentication, persistence, monitoring and infrastructure actions are not implemented yet.

## License

No license has been selected yet. All rights remain with the copyright holders unless a license is added.
