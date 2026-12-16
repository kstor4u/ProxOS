# Architecture

## Runtime boundaries

The Vue frontend communicates with the ProxOS API over HTTPS (REST) and Socket.IO. The backend owns authentication, authorization, validation, audit logging, persistence and all communication with Proxmox VE.

The browser must never receive Proxmox API credentials and must never call a Proxmox node directly.

## Initial modules

- `proxmox`: typed API client, node inventory, validated QEMU/LXC provisioning from active storage, templates and optional ISO boot, guest operations, snapshots, backups and task tracking.
- `his`: optional adapter for selected HIS capabilities; no arbitrary shell execution.
- `monitoring`: polling/streaming, normalization and retention policy.
- `workers`: bounded background jobs for long-running operations.
- `telegram`: optional long-polling bot adapter with ProxOS account mapping and role-checked commands.

## Host network boundary

The first implementation is limited to read-only interface and NetworkManager connectivity diagnostics. A separate, unprivileged systemd agent on the Linux ProxOS host connects to the Express API through an optional read-only Unix-socket mount. The frontend and backend expose the result to administrators only. Wi-Fi scanning or changes, captive portal interaction, VPNs and routes are not implemented. The security boundaries and phased delivery gates are documented in [Host network management](HOST_NETWORK_DESIGN.md).

## Data

MongoDB stores application users, server connection metadata, encrypted credentials, preferences, task history and audit events. High-frequency metrics should not be persisted indefinitely at raw sampling frequency.

## Security

Use least-privilege Proxmox API tokens, encryption at rest with keys kept outside MongoDB, strict input schemas, per-action authorization, audit logs, TLS and explicit confirmation for disruptive actions. The optional Telegram adapter maps Telegram IDs to ProxOS accounts and re-checks current roles before every command.
