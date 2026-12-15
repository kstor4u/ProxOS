# Architecture

## Runtime boundaries

The Vue frontend communicates with the ProxOS API over HTTPS (REST) and Socket.IO. The backend owns authentication, authorization, validation, audit logging, persistence and all communication with Proxmox VE.

The browser must never receive Proxmox API credentials and must never call a Proxmox node directly.

## Initial modules

- `proxmox`: typed API client, node inventory, guests, storage, snapshots, backups and task tracking.
- `his`: optional adapter for selected HIS capabilities; no arbitrary shell execution.
- `monitoring`: polling/streaming, normalization and retention policy.
- `workers`: bounded background jobs for long-running operations.

## Data

MongoDB stores application users, server connection metadata, encrypted credentials, preferences, task history and audit events. High-frequency metrics should not be persisted indefinitely at raw sampling frequency.

## Security

Use least-privilege Proxmox API tokens, encryption at rest with keys kept outside MongoDB, strict input schemas, per-action authorization, audit logs, TLS and explicit confirmation for disruptive actions. Production authentication and secret encryption are not implemented in this scaffold.
