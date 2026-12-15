# Deployment

The Compose file is an initial development-oriented baseline. Before production use, add TLS termination, authentication, persistent secret management, backups, network restrictions and hardened container settings.

Create `backend/.env` from `backend/.env.example` before starting the stack. Do not commit the resulting file.
