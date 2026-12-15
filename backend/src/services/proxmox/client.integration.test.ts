import { createServer, type Server } from 'node:http'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ProxmoxApiError, ProxmoxClient } from './client.js'

const credentials = {
  // A documentation-only address inside the test allowlist. The test transport
  // forwards requests to its loopback HTTP server without changing production code.
  baseUrl: 'https://192.168.1.10:8006',
  username: 'proxos@pve',
  tokenId: 'integration-test',
  tokenSecret: 'test-only-secret',
}
const allowedCidrs = ['192.168.1.0/24']

describe('ProxmoxClient integration with a simulated API server', () => {
  let server: Server | undefined

  afterEach(async () => {
    if (!server) return
    const current = server
    server = undefined
    await new Promise<void>((resolve, reject) => {
      current.close((error) => error ? reject(error) : resolve())
    })
  })

  it('exchanges authenticated requests for node, VM, CT and task data', async () => {
    const received: Array<{ method: string; url: string; authorization?: string }> = []
    server = createServer((req, res) => {
      received.push({
        method: req.method ?? 'GET',
        url: req.url ?? '/',
        authorization: req.headers.authorization,
      })
      res.setHeader('content-type', 'application/json')

      const path = req.url ?? ''
      if (path === '/api2/json/version') {
        res.end(JSON.stringify({ data: { version: '8.3.0', release: '8.3', repoid: 'simulated' } }))
      } else if (path === '/api2/json/nodes') {
        res.end(JSON.stringify({ data: [{ node: 'pve-test', status: 'online', maxcpu: 8 }] }))
      } else if (path === '/api2/json/nodes/pve-test/qemu') {
        res.end(JSON.stringify({ data: [{ vmid: 100, name: 'test-vm', status: 'running' }] }))
      } else if (path === '/api2/json/nodes/pve-test/lxc') {
        res.end(JSON.stringify({ data: [{ vmid: 101, name: 'test-ct', status: 'running' }] }))
      } else if (path === '/api2/json/nodes/pve-test/qemu/100/status/start' && req.method === 'POST') {
        res.end(JSON.stringify({ data: 'UPID:pve-test:00001234:00000001:00000001:qmstart:100:root@pam:' }))
      } else if (path.includes('/tasks/') && path.endsWith('/status')) {
        res.end(JSON.stringify({ data: { status: 'stopped', exitstatus: 'OK' } }))
      } else {
        res.statusCode = 404
        res.end(JSON.stringify({ errors: 'not found' }))
      }
    })

    await new Promise<void>((resolve, reject) => {
      server?.once('error', reject)
      server?.listen(0, '127.0.0.1', resolve)
    })
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Simulated API server did not bind a TCP port')

    const request: typeof fetch = (input, init) => {
      const target = new URL(String(input))
      return fetch(`http://127.0.0.1:${address.port}${target.pathname}${target.search}`, init)
    }
    const client = new ProxmoxClient(credentials, request, 2_000, allowedCidrs)

    await expect(client.getVersion()).resolves.toMatchObject({ version: '8.3.0' })
    await expect(client.getNodes()).resolves.toMatchObject([{ node: 'pve-test', status: 'online' }])
    await expect(client.getNodeQemu('pve-test')).resolves.toMatchObject([{ vmid: 100, name: 'test-vm' }])
    await expect(client.getNodeLxc('pve-test')).resolves.toMatchObject([{ vmid: 101, name: 'test-ct' }])

    const upid = await client.runGuestAction('pve-test', 'qemu', 100, 'start')
    await expect(client.getTaskStatus('pve-test', upid)).resolves.toMatchObject({ status: 'stopped', exitstatus: 'OK' })

    expect(received).toHaveLength(6)
    expect(received.every((request) =>
      request.authorization === 'PVEAPIToken=proxos@pve!integration-test=test-only-secret',
    )).toBe(true)
    expect(received.map((request) => request.method)).toEqual(['GET', 'GET', 'GET', 'GET', 'POST', 'GET'])
    expect(received[4]?.url).toBe('/api2/json/nodes/pve-test/qemu/100/status/start')
    expect(received[5]?.url).toContain('/api2/json/nodes/pve-test/tasks/UPID%3A')
  })

  it('lists, creates, deletes and rolls back QEMU/LXC snapshots using Proxmox API requests', async () => {
    const received: Array<{ method: string; url: string; authorization?: string; contentType?: string; body?: string }> = []
    server = createServer((req, res) => {
      const chunks: Buffer[] = []
      req.on('data', (chunk: Buffer) => chunks.push(chunk))
      req.on('end', () => {
        received.push({
          method: req.method ?? 'GET',
          url: req.url ?? '/',
          authorization: req.headers.authorization,
          contentType: req.headers['content-type'],
          body: Buffer.concat(chunks).toString('utf8'),
        })
        res.setHeader('content-type', 'application/json')
        if (req.url === '/api2/json/nodes/pve-test/qemu/100/snapshot' && req.method === 'GET') {
          res.end(JSON.stringify({ data: [{ name: 'before-upgrade', snaptime: 1765800000, description: 'safe point' }] }))
        } else if (req.url === '/api2/json/nodes/pve-test/qemu/100/snapshot' && req.method === 'POST') {
          res.end(JSON.stringify({ data: 'UPID:pve-test:00001234:00000001:00000002:qmsnapshot:100:root@pam:' }))
        } else if (req.url === '/api2/json/nodes/pve-test/qemu/100/snapshot/before-upgrade' && req.method === 'DELETE') {
          res.end(JSON.stringify({ data: 'UPID:pve-test:00001234:00000001:00000003:qmdelsnapshot:100:root@pam:' }))
        } else if (req.url === '/api2/json/nodes/pve-test/lxc/101/snapshot/known-good/rollback' && req.method === 'POST') {
          res.end(JSON.stringify({ data: 'UPID:pve-test:00001234:00000001:00000004:vzrollback:101:root@pam:' }))
        } else {
          res.statusCode = 404
          res.end(JSON.stringify({ errors: 'not found' }))
        }
      })
    })
    await new Promise<void>((resolve, reject) => {
      server?.once('error', reject)
      server?.listen(0, '127.0.0.1', resolve)
    })
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Simulated API server did not bind a TCP port')
    const request: typeof fetch = (input, init) => {
      const target = new URL(String(input))
      return fetch(`http://127.0.0.1:${address.port}${target.pathname}${target.search}`, init)
    }
    const client = new ProxmoxClient(credentials, request, 2_000, allowedCidrs)

    await expect(client.getGuestSnapshots('pve-test', 'qemu', 100)).resolves.toMatchObject([
      { name: 'before-upgrade', description: 'safe point' },
    ])
    await expect(client.createGuestSnapshot('pve-test', 'qemu', 100, 'after-upgrade', 'safe point')).resolves.toContain('UPID:')
    await expect(client.deleteGuestSnapshot('pve-test', 'qemu', 100, 'before-upgrade')).resolves.toContain('UPID:')
    await expect(client.rollbackGuestSnapshot('pve-test', 'lxc', 101, 'known-good')).resolves.toContain('UPID:')

    expect(received.map(({ method, url }) => [method, url])).toEqual([
      ['GET', '/api2/json/nodes/pve-test/qemu/100/snapshot'],
      ['POST', '/api2/json/nodes/pve-test/qemu/100/snapshot'],
      ['DELETE', '/api2/json/nodes/pve-test/qemu/100/snapshot/before-upgrade'],
      ['POST', '/api2/json/nodes/pve-test/lxc/101/snapshot/known-good/rollback'],
    ])
    expect(received[1]).toMatchObject({
      authorization: 'PVEAPIToken=proxos@pve!integration-test=test-only-secret',
      contentType: 'application/x-www-form-urlencoded',
      body: 'snapname=after-upgrade&description=safe+point',
    })
    expect(received.every((request) =>
      request.authorization === 'PVEAPIToken=proxos@pve!integration-test=test-only-secret',
    )).toBe(true)
  })

  it('lists, creates and restores backups through validated Proxmox API endpoints', async () => {
    const received: Array<{ method: string; url: string; authorization?: string; contentType?: string; body?: string }> = []
    const archive = 'local:backup/vzdump-qemu-100-2026_12_15-19_30_00.vma.zst'
    server = createServer((req, res) => {
      const chunks: Buffer[] = []
      req.on('data', (chunk: Buffer) => chunks.push(chunk))
      req.on('end', () => {
        received.push({
          method: req.method ?? 'GET',
          url: req.url ?? '/',
          authorization: req.headers.authorization,
          contentType: req.headers['content-type'],
          body: Buffer.concat(chunks).toString('utf8'),
        })
        res.setHeader('content-type', 'application/json')
        if (req.url === '/api2/json/nodes/pve-test/storage/local/content?content=backup&vmid=100' && req.method === 'GET') {
          res.end(JSON.stringify({ data: [{ volid: archive, format: 'vma.zst', size: 1024, vmid: 100 }] }))
        } else if (req.url === '/api2/json/nodes/pve-test/vzdump' && req.method === 'POST') {
          res.end(JSON.stringify({ data: 'UPID:pve-test:00001234:00000001:00000005:vzdump:100:root@pam:' }))
        } else if (req.url === '/api2/json/nodes/pve-test/qemu' && req.method === 'POST') {
          res.end(JSON.stringify({ data: 'UPID:pve-test:00001234:00000001:00000006:qmrestore:200:root@pam:' }))
        } else {
          res.statusCode = 404
          res.end(JSON.stringify({ errors: 'not found' }))
        }
      })
    })
    await new Promise<void>((resolve, reject) => {
      server?.once('error', reject)
      server?.listen(0, '127.0.0.1', resolve)
    })
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Simulated API server did not bind a TCP port')
    const request: typeof fetch = (input, init) => {
      const target = new URL(String(input))
      return fetch(`http://127.0.0.1:${address.port}${target.pathname}${target.search}`, init)
    }
    const client = new ProxmoxClient(credentials, request, 2_000, allowedCidrs)

    await expect(client.getGuestBackups('pve-test', 'qemu', 100, 'local')).resolves.toMatchObject([{ volid: archive, vmid: 100 }])
    await expect(client.createGuestBackup('pve-test', 'qemu', 100, 'local')).resolves.toContain('UPID:')
    await expect(client.restoreGuestBackup('pve-test', 'qemu', archive, 200)).resolves.toContain('UPID:')

    expect(received.map(({ method, url }) => [method, url])).toEqual([
      ['GET', '/api2/json/nodes/pve-test/storage/local/content?content=backup&vmid=100'],
      ['POST', '/api2/json/nodes/pve-test/vzdump'],
      ['POST', '/api2/json/nodes/pve-test/qemu'],
    ])
    expect(received[1]).toMatchObject({
      contentType: 'application/x-www-form-urlencoded',
      body: 'vmid=100&mode=snapshot&storage=local&compress=zstd',
    })
    expect(received[2]).toMatchObject({
      contentType: 'application/x-www-form-urlencoded',
      body: 'vmid=200&archive=local%3Abackup%2Fvzdump-qemu-100-2026_12_15-19_30_00.vma.zst&unique=1',
    })
    expect(received.every((request) =>
      request.authorization === 'PVEAPIToken=proxos@pve!integration-test=test-only-secret',
    )).toBe(true)
  })

  it('rejects unsafe backup storage names and restore archives before network access', () => {
    const request = vi.fn<typeof fetch>()
    const client = new ProxmoxClient(credentials, request, 2_000, allowedCidrs)
    expect(() => client.getGuestBackups('pve-test', 'qemu', 100, '../local')).toThrow('stockage')
    expect(() => client.restoreGuestBackup('pve-test', 'qemu', 'local:backup/../../etc/passwd', 200)).toThrow('Archive')
    expect(() => client.restoreGuestBackup('pve-test', 'qemu', 'local:backup/vzdump-lxc-100-2026_12_15-19_30_00.tar.zst', 200)).toThrow('Archive')
    expect(() => client.restoreGuestBackup('pve-test', 'qemu', 'local:backup/vzdump-qemu-100-2026_12_15-19_30_00.vma.zst', 100)).toThrow('Archive')
    expect(request).not.toHaveBeenCalled()
  })

  it('maps simulated permission failures to a safe Proxmox API error', async () => {
    server = createServer((_req, res) => {
      res.statusCode = 403
      res.setHeader('content-type', 'application/json')
      res.end(JSON.stringify({ errors: 'permission denied; internal details omitted' }))
    })
    await new Promise<void>((resolve, reject) => {
      server?.once('error', reject)
      server?.listen(0, '127.0.0.1', resolve)
    })
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Simulated API server did not bind a TCP port')

    const request: typeof fetch = (input, init) => {
      const target = new URL(String(input))
      return fetch(`http://127.0.0.1:${address.port}${target.pathname}${target.search}`, init)
    }
    const client = new ProxmoxClient(credentials, request, 2_000, allowedCidrs)

    await expect(client.getNodes()).rejects.toMatchObject({
      name: 'ProxmoxApiError',
      status: 403,
      message: 'Authentification refusée ou permissions API insuffisantes.',
    } satisfies Partial<ProxmoxApiError>)
  })

  it('lists LXC templates and submits validated QEMU/LXC creation form bodies', async () => {
    const received: Array<{ method: string; url: string; contentType?: string; body?: string }> = []
    const template = 'local:vztmpl/debian-12-standard_12.7-1_amd64.tar.zst'
    const iso = 'local:iso/debian-12.5.0-amd64-netinst.iso'
    server = createServer((req, res) => {
      const chunks: Buffer[] = []
      req.on('data', (chunk: Buffer) => chunks.push(chunk))
      req.on('end', () => {
        received.push({ method: req.method ?? 'GET', url: req.url ?? '/', contentType: req.headers['content-type'], body: Buffer.concat(chunks).toString('utf8') })
        res.setHeader('content-type', 'application/json')
        if (req.url === '/api2/json/nodes/pve-test/storage/local/content?content=vztmpl' && req.method === 'GET') {
          res.end(JSON.stringify({ data: [{ volid: template, format: 'tzst', size: 1024 }] }))
        } else if (req.url === '/api2/json/nodes/pve-test/storage/local/content?content=iso' && req.method === 'GET') {
          res.end(JSON.stringify({ data: [{ volid: iso, format: 'iso', size: 2048 }] }))
        } else if (req.url === '/api2/json/nodes/pve-test/qemu' && req.method === 'POST') {
          res.end(JSON.stringify({ data: 'UPID:pve-test:00001234:00000001:00000007:qmcreate:300:root@pam:' }))
        } else if (req.url === '/api2/json/nodes/pve-test/lxc' && req.method === 'POST') {
          res.end(JSON.stringify({ data: 'UPID:pve-test:00001234:00000001:00000008:vzcreate:301:root@pam:' }))
        } else {
          res.statusCode = 404
          res.end(JSON.stringify({ errors: 'not found' }))
        }
      })
    })
    await new Promise<void>((resolve, reject) => {
      server?.once('error', reject)
      server?.listen(0, '127.0.0.1', resolve)
    })
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Simulated API server did not bind a TCP port')
    const request: typeof fetch = (input, init) => {
      const target = new URL(String(input))
      return fetch(`http://127.0.0.1:${address.port}${target.pathname}${target.search}`, init)
    }
    const client = new ProxmoxClient(credentials, request, 2_000, allowedCidrs)

    await expect(client.getStorageContent('pve-test', 'local', 'vztmpl')).resolves.toMatchObject([{ volid: template }])
    await expect(client.getStorageContent('pve-test', 'local', 'iso')).resolves.toMatchObject([{ volid: iso }])
    await expect(client.createQemu('pve-test', {
      vmid: 300, name: 'new-vm', cores: 4, memory: 4096, diskStorage: 'local-lvm', diskSizeGb: 40, bridge: 'vmbr0', iso,
    })).resolves.toContain('UPID:')
    await expect(client.createLxc('pve-test', {
      vmid: 301, hostname: 'new-container', cores: 2, memory: 1024, template, rootfsStorage: 'local-lvm', diskSizeGb: 8, bridge: 'vmbr0',
    })).resolves.toContain('UPID:')

    expect(received.map(({ method, url }) => [method, url])).toEqual([
      ['GET', '/api2/json/nodes/pve-test/storage/local/content?content=vztmpl'],
      ['GET', '/api2/json/nodes/pve-test/storage/local/content?content=iso'],
      ['POST', '/api2/json/nodes/pve-test/qemu'],
      ['POST', '/api2/json/nodes/pve-test/lxc'],
    ])
    expect(received[2]).toMatchObject({
      contentType: 'application/x-www-form-urlencoded',
      body: 'vmid=300&name=new-vm&cores=4&sockets=1&memory=4096&ostype=l26&scsihw=virtio-scsi-pci&scsi0=local-lvm%3A40&net0=virtio%2Cbridge%3Dvmbr0&agent=1&onboot=0&boot=order%3Dide2%3Bscsi0&ide2=local%3Aiso%2Fdebian-12.5.0-amd64-netinst.iso%2Cmedia%3Dcdrom',
    })
    expect(received[3]).toMatchObject({
      contentType: 'application/x-www-form-urlencoded',
      body: 'vmid=301&hostname=new-container&cores=2&memory=1024&ostemplate=local%3Avztmpl%2Fdebian-12-standard_12.7-1_amd64.tar.zst&rootfs=local-lvm%3A8&net0=name%3Deth0%2Cbridge%3Dvmbr0%2Cip%3Ddhcp&unprivileged=1&start=0&onboot=0',
    })
  })

  it('rejects unsafe VM and container creation options before network access', () => {
    const request = vi.fn<typeof fetch>()
    const client = new ProxmoxClient(credentials, request, 2_000, allowedCidrs)
    expect(() => client.createQemu('pve-test', { vmid: 99, name: 'bad', cores: 2, memory: 2048, diskStorage: 'local', diskSizeGb: 32, bridge: 'vmbr0' })).toThrow('Paramètres')
    expect(() => client.createLxc('pve-test', { vmid: 301, hostname: 'bad', cores: 2, memory: 1024, template: 'local:vztmpl/../../etc/passwd.tar.gz', rootfsStorage: 'local', diskSizeGb: 8, bridge: 'vmbr0' })).toThrow('Paramètres')
    expect(request).not.toHaveBeenCalled()
  })

})
