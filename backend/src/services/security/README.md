# Credential encryption

ProxOS encrypts Proxmox API token secrets with AES-256-GCM before persistence.

Generate a key outside the repository:

```bash
openssl rand -base64 32
```

Set the result as `PROXOS_ENCRYPTION_KEY` in the backend runtime environment or a secret manager. Never commit the key, put it in frontend variables, log it, or reuse it across environments.

Losing the key makes previously stored token secrets unrecoverable. Rotate it only with a deliberate decrypt-and-re-encrypt migration. Back it up securely.

The model marks encrypted fields as excluded from ordinary Mongoose queries. This is defense in depth, not a substitute for authorization. Do not expose connection CRUD routes until user authentication and per-owner authorization are implemented.
