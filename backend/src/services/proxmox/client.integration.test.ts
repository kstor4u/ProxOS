import { createServer, type Server } from 'node:http'
import { afterEach, describe, expect, it } from 'vitest'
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
})
