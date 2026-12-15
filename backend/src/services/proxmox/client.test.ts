import { describe, expect, it, vi } from 'vitest'
import { ProxmoxApiError, ProxmoxClient } from './client.js'

const credentials = {
  baseUrl: 'https://pve.example.test:8006',
  username: 'proxos@pve',
  tokenId: 'proxos-readonly',
  tokenSecret: 'secret-value',
}

describe('ProxmoxClient', () => {
  it('refuse HTTP et les URL contenant des identifiants', () => {
    expect(() => new ProxmoxClient({ ...credentials, baseUrl: 'http://pve.example.test' })).toThrow('exige HTTPS')
    expect(() => new ProxmoxClient({ ...credentials, baseUrl: 'https://user:pass@pve.example.test' })).toThrow('identifiants')
  })

  it('appelle l’API version avec un jeton API dans le header', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ data: { version: '8.3.0', release: '8.3', repoid: 'abc' } })),
    )
    const client = new ProxmoxClient(credentials, request)
    await expect(client.getVersion()).resolves.toMatchObject({ version: '8.3.0' })
    expect(request).toHaveBeenCalledWith(
      'https://pve.example.test:8006/api2/json/version',
      expect.objectContaining({
        method: 'GET',
        redirect: 'error',
        headers: expect.objectContaining({
          Authorization: 'PVEAPIToken=proxos@pve!proxos-readonly=secret-value',
        }),
      }),
    )
  })

  it('transforme les refus d’authentification en erreur explicite', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(new Response('', { status: 401 }))
    const client = new ProxmoxClient(credentials, request)
    await expect(client.getNodes()).rejects.toThrow('Authentification refusée')
  })

  it('ne révèle pas les détails réseau en cas de panne', async () => {
    const request = vi.fn<typeof fetch>().mockRejectedValue(new Error('private network detail'))
    const client = new ProxmoxClient(credentials, request)
    await expect(client.getNodes()).rejects.toThrow(ProxmoxApiError)
    await expect(client.getNodes()).rejects.not.toThrow('private network detail')
  })
})
