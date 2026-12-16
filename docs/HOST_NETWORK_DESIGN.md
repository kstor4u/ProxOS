# Host network management: proposal

**Status:** architecture proposal for issue #3. This document does not enable host network access or change any network configuration.

## Scope and current deployment

The feature manages only the Linux machine that runs ProxOS. It does not configure Proxmox VE servers, guests, or the networks managed by Proxmox. The first supported host profile should be Linux with systemd and NetworkManager. Other operating systems, unsupported network managers, a missing agent, or a failed compatibility check must leave the feature unavailable and read-only.

Today the Vue application calls the Express API. The API owns session and role checks, validation, audit logging, MongoDB access, and Proxmox API calls. The Compose deployment keeps MongoDB private, exposes only the frontend on loopback, and runs backend and frontend as unprivileged containers with all Linux capabilities dropped. There is no host control service or host socket mount. The network feature therefore needs a new, explicit host boundary; it must not be added by granting the existing API container general host privileges.

## Proposed boundary

Keep the existing browser → Express API → adapter flow. Add a separate, optional TypeScript host agent installed as a systemd service on the ProxOS host. The agent talks to NetworkManager over its D-Bus API. It exposes a small, versioned request protocol over one Unix domain socket. It is not an HTTP proxy, shell, general D-Bus proxy, or Proxmox client.

The backend receives access to that socket through a read-only bind mount of a dedicated host runtime directory and one supplemental group. The directory is owned by the agent, contains only its socket, and is not writable by the backend. Compose does not use host networking, `privileged`, the Docker socket, `CAP_NET_ADMIN`, or broad host filesystem mounts. If the socket is absent or incompatible, the API reports the host feature as unavailable. Socket startup order and read-only bind-mount behavior must be proven in the deployment integration test before enabling the mount by default.

The agent runs under a dedicated unprivileged system account with no Linux capabilities. This tranche provides no custom D-Bus or Polkit rule. The agent's code limits its own D-Bus calls, but that allowlist is not an OS sandbox and does not constrain a compromised agent process. Effective permissions come from the host's system-bus and NetworkManager policy; verify them on a VM for each supported host profile using [the validation procedure](./HOST_NETWORK_VM_VALIDATION.md). The service uses systemd sandboxing and resource limits. A compromised backend can still request the operations in the agent's fixed API, so those operations must remain narrow, admin-only, rate-limited, independently validated, and audited. This is a reduced, explicit capability boundary, not a claim that the backend is harmless if compromised.

The agent accepts only typed actions such as reading device state, scanning Wi-Fi, activating a validated Wi-Fi profile, or managing an explicitly configured WireGuard tunnel. It validates again even though the API validates. It never accepts a command, executable, path, D-Bus method, arbitrary profile blob, URL to fetch, or arbitrary route. The initial read-only agent pins upstream [`dbus-native` 0.16.3](https://github.com/sidorares/dbus-native): its current package ships checked TypeScript declarations, uses a pure JavaScript implementation, and requires Node 22.12 or newer. The Homebridge fork explicitly says it is retired and directs users back to upstream. This selection only establishes the typed D-Bus transport; supported NetworkManager versions and D-Bus property compatibility still require integration validation. No shell commands are constructed. If the library cannot safely cover a later operation, stop and revisit the agent rather than falling back to arbitrary shell execution.

## Access, data and secrets

- All host network routes require an authenticated administrator session and the existing CSRF protections. Host-wide access is administrator-only; Proxmox server ownership is not used as a substitute for host authorization.
- The backend sends Wi-Fi credentials to the local agent only for the duration of a request. Neither backend nor agent logs, audit records, task history, API responses, or MongoDB retain or return them. The agent asks NetworkManager to store system profiles with restrictive permissions; secrets are never included in profile-list responses.
- For WireGuard, key generation should happen on the host. A private key stays in NetworkManager's protected profile or an agent-owned root-readable credential file. It is never returned to Vue or persisted in MongoDB. Imported keys, if later supported, are one-time inputs and follow the same redaction and storage rules.
- Audit records contain the acting ProxOS user, operation, interface/profile identifier, result and transaction identifier, but no passphrases, private keys, QR payloads, or complete NetworkManager profile.
- Host state is a property of the ProxOS installation, not an arbitrary user's Proxmox inventory. Do not expose host secrets or host configuration through non-admin overview endpoints.

## Disruption protection and recovery

Any change that can interrupt access to ProxOS uses a staged transaction. Keep the existing connection intact; create a candidate profile, apply it without making it the persistent boot default, and start an independent rollback deadline before activation. Require an authenticated administrator to confirm the new path from the UI before committing. If confirmation does not arrive, the agent restores the prior profile and removes the candidate. A cancel action rolls back immediately. A restart or reboot must not lose the deadline or leave the candidate as the persistent default; persist only the minimal transaction metadata with restrictive permissions and validate recovery behavior in a VM before release.

If ProxOS becomes unreachable, the user must be able to wait for automatic rollback or use local host recovery. The UI displays the deadline and does not report success until the agent confirms commit. Rollback status must be observable after connectivity returns. VPN routing is opt-in and explicit: the first WireGuard tranche does not silently replace the host default route or install a kill switch. Routing policy changes receive the same transaction, confirmation, and rollback treatment as Wi-Fi changes.

## Captive portal approach

Do not automate acceptance, solve challenges, replay credentials, or bypass a portal. Prefer NetworkManager's connectivity state to identify a captive portal and return a sanitized portal URL/status. A normal browser on the administrator's workstation does not share the ProxOS host's network path, so simply opening that URL there may not authenticate the host.

An interactive portal view therefore needs a separately reviewed, disposable browser component on the host egress path. It must not be an iframe in the main application, a general backend URL fetcher, or an unrestricted reverse proxy. It needs strict isolation from the API, Docker, MongoDB, Proxmox management ranges, host-local services and the agent socket; narrow egress controls; short-lived sessions; and no persistence of portal cookies or submitted credentials by ProxOS. Portal redirects and third-party identity providers make destination policy difficult. Treat that component as a design spike with a security review and a manual local-browser fallback; do not ship it until isolation can be demonstrated. If a safe boundary cannot be demonstrated, defer interactive portal rendering and keep detection/status read-only.

## Delivery plan

Each stage is a separate reviewable PR. Do not combine Wi-Fi, portal browser, and VPN into one implementation.

1. **Agent foundation and read-only diagnostics.** Select and pin the D-Bus client; document supported host versions; install the unprivileged systemd service; verify the effective NetworkManager D-Bus/Polkit rights on each supported host profile; add a versioned Unix-socket protocol; return compatibility, NetworkManager, interface and connectivity status only. Keep the feature disabled when prerequisites are absent. No profile writes or route changes.
2. **Wi-Fi scan and profile inventory.** Add sanitized scan results and saved-profile metadata without secrets. Bound scans, rate-limit requests, validate identifiers, and test that secrets cannot appear in API, logs, or audit records.
3. **Wi-Fi connect/disconnect and rollback.** Add the staged transaction, deadline, confirmation, cancellation and crash/reboot recovery before enabling any connection change. Use mocked D-Bus tests in CI and a disposable Linux VM for manual system integration. Never run network-changing tests on a developer machine or CI runner.
4. **Captive portal detection and assisted authentication.** First ship detection and status only. Separately prototype the isolated browser boundary described above; proceed to an interactive experience only after redirect/egress isolation, credential handling, and recovery are reviewed.
5. **WireGuard.** Add a constrained profile model, host-side key handling, explicit routing policy, status and start/stop actions. Keep full-tunnel routing and kill-switch behavior outside the first iteration; later policy changes require their own explicit design and rollback review.
6. **OpenVPN (optional).** Reassess demand, host prerequisites, profile/parser risk and maintenance burden after WireGuard. It is not a prerequisite for the first release.

## Stage 1 acceptance criteria

The first read-only tranche is acceptable only when all of the following are true:

- The agent starts as `proxos-net-agent`, has an empty Linux capability set, and is restricted to `AF_UNIX`; it does not run as root or execute shell commands.
- The agent exposes only `GET /v1/status` over the Unix socket. It rejects request bodies and other methods/paths, bounds headers, connections, each D-Bus message (64 KiB), total snapshot duration (5 seconds), serialized output (48 KiB), returned devices and returned addresses, and never listens on TCP.
- The agent code's D-Bus call surface is limited to object introspection, `GetDevices` and `org.freedesktop.DBus.Properties.Get` reads for `Version`, `State`, `Connectivity`, `Interface`, `DeviceType`, `Ip4Config`, `Ip6Config` and `AddressData`. Tests use a fake bus and assert that SSIDs, hardware secrets and unrelated properties are never queried or returned. This code allowlist is not a D-Bus sandbox: a compromised agent process could attempt other calls permitted to its Unix account by the host's system-bus and NetworkManager Polkit policy. This tranche adds no D-Bus policy or Polkit rule. Verify the effective host policy on the supported VM matrix before enabling the service; do not claim process-compromise containment.
- Unsupported OS, a missing service, a timeout or malformed D-Bus data produce a generic unavailable/partial response without raw D-Bus errors. The response schema rejects extra fields and non-IP address strings.
- The backend endpoint is protected by the persisted `requireAdmin` check, strictly validates the agent response, limits response bytes and fails closed if the socket is absent. Existing middleware tests continue to prove unauthenticated and non-admin requests are rejected.
- Compose leaves the feature disabled by default. The opt-in overlay grants only the backend a read-only mount of the dedicated runtime directory and the agent's supplemental group; it does not expose the system D-Bus socket or Docker socket.
- systemd creates `/run/proxos-network-agent` owned by `proxos-net-agent:proxos-net-agent` with mode `0750`; `UMask=0007` plus the service's explicit `chmod(0660)` makes `agent.sock` owned by that account/group and connectable by group members. The numeric group is added only to the backend container. The read-only bind mount prevents filesystem writes through the mount, while the socket's group write bit is needed for Unix-socket connect. Linux UID/GID mapping and Docker rootless behavior can change the effective access and must be checked on the target VM.
- CI runs agent tests against a fake D-Bus bus, backend contract tests, all builds, and validates both Compose configurations. No CI or development test connects to the host system bus or changes host networking.
- Stage 1 stores no profiles, credentials or transaction state and performs no network writes; therefore there is no state to recover after reboot. Start/confirmation/rollback code remains a separate future tranche with its own VM tests and review.

Passing CI proves the simulated protocol and container configuration, not compatibility with every real Linux distribution. Before enabling the optional overlay on a production host, a human operator must validate the exact NetworkManager version and effective D-Bus/Polkit permissions, socket owner/group/mode, read-only bind-mount connectivity and recovery access on a disposable Linux VM or isolated host.

The reproducible operator procedure, command list, support-matrix evidence fields, non-mutation checks, and GO/NO-GO gates are maintained in [HOST_NETWORK_VM_VALIDATION.md](./HOST_NETWORK_VM_VALIDATION.md). Until a human records a GO for an exact tested OS/systemd/NetworkManager/Docker tuple, the optional overlay must remain disabled. This gate also blocks Wi-Fi scanning and all later host-network functionality; CI success is not a substitute for the VM evidence.

## Verification gates

- Unit and integration tests verify the controls relevant to each delivered stage. Stage 1 uses a fake NetworkManager/D-Bus client and exercises the real Express session, persisted-role middleware and CSRF middleware with mocked persistence. It has request/response bounds and agent connection limits, but no host-network write route, audit event or mutation rate limiter; any future mutation stage must add those controls and tests before release.
- Integration tests run against a fake D-Bus service or disposable Linux VM. They must never change the CI runner or developer host network.
- Transaction tests cover confirmation, cancel, timeout, agent restart, host reboot, rollback failure, and unavailable ProxOS connectivity. A rollback failure must raise an actionable local recovery status and must not be reported as success.
- Deployment tests verify that only the intended socket is reachable from the backend, the mount is not writable, frontend/MongoDB cannot reach it, and current container hardening remains in force.
- Before enabling write operations, review the exact D-Bus/Polkit permissions, supported NetworkManager versions, secret storage, threat model, local recovery instructions and VM test results.

## Human decisions before enabling host management

- Confirm the supported Linux distributions and NetworkManager versions; systemd and NetworkManager are the initial prerequisites.
- Confirm the tested Node.js and NetworkManager version support matrix for the pinned TypeScript D-Bus client and its system-bus security behavior.
- Confirm whether the host's default D-Bus/Polkit policy grants the service account only the expected read access. Stage 1 does not install a restrictive bus policy, and its in-process method allowlist does not constrain a compromised agent.
- On a disposable Linux VM, prove the Unix-socket mount is read-only and reachable by only the backend's supplemental group without broadening its filesystem or capabilities.
- Choose the transaction watchdog/recovery mechanism and prove it survives agent restart and host reboot before any write operation is designed.
- Decide whether captive portal interaction can meet isolation requirements. Detection-only is the safe fallback.
- Define the least-privilege NetworkManager D-Bus/Polkit action set and which administrators may operate this single host before any write operation is considered.
