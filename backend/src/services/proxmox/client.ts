export interface ProxmoxCredentials {
  baseUrl: string
  username: string
  tokenId: string
  tokenSecret: string
}

export interface ProxmoxVersion {
  version: string
  release: string
  repoid: string
}

export interface ProxmoxNode {
  node: string
  status: string
  cpu?: number
  maxcpu?: number
  mem?: number
  maxmem?: number
}

type FetchLike = typeof fetch

export class ProxmoxApiError extends Error {
  constructor(message: string, public readonly status?: number) {
    super(message)
    this.name = 'ProxmoxApiError'
  }
}

function normalizeBaseUrl(value: string): string {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new ProxmoxApiError('URL Proxmox invalide.')
  }

  if (url.protocol !== 'https:') {
    throw new ProxmoxApiError('La connexion Proxmox exige HTTPS.')
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new ProxmoxApiError('La base URL ne doit contenir ni identifiants, ni paramètres, ni fragment.')
  }
  if (url.pathname !== '/' && url.pathname !== '') {
    throw new ProxmoxApiError('La base URL doit désigner la racine du serveur Proxmox.')
  }

  return url.origin
}

export class ProxmoxClient {
  private readonly baseUrl: string
  private readonly authorization: string

  constructor(
    credentials: ProxmoxCredentials,
    private readonly request: FetchLike = fetch,
    private readonly timeoutMs = 8_000,
  ) {
    this.baseUrl = normalizeBaseUrl(credentials.baseUrl)

    const safeParts = [credentials.username, credentials.tokenId, credentials.tokenSecret]
    if (safeParts.some((part) => !part || /[\r\n;]/.test(part))) {
      throw new ProxmoxApiError('Les identifiants API Proxmox sont invalides.')
    }

    this.authorization = `PVEAPIToken=${credentials.username}!${credentials.tokenId}=${credentials.tokenSecret}`
  }

  private async get<T>(path: string): Promise<T> {
    let response: Response
    try {
      response = await this.request(`${this.baseUrl}/api2/json${path}`, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: this.authorization,
        },
        signal: AbortSignal.timeout(this.timeoutMs),
        redirect: 'error',
      })
    } catch (error) {
      if (error instanceof ProxmoxApiError) throw error
      if (error instanceof Error && error.name === 'TimeoutError') {
        throw new ProxmoxApiError('Le serveur Proxmox ne répond pas dans le délai imparti.')
      }
      throw new ProxmoxApiError('Connexion au serveur Proxmox impossible.')
    }

    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new ProxmoxApiError('Authentification refusée ou permissions API insuffisantes.', response.status)
      }
      throw new ProxmoxApiError(`Erreur renvoyée par Proxmox (HTTP ${response.status}).`, response.status)
    }

    let payload: { data?: T }
    try {
      payload = await response.json() as { data?: T }
    } catch {
      throw new ProxmoxApiError('Réponse JSON Proxmox invalide.')
    }
    if (payload.data === undefined) {
      throw new ProxmoxApiError('La réponse Proxmox ne contient pas de données.')
    }
    return payload.data
  }

  getVersion(): Promise<ProxmoxVersion> {
    return this.get<ProxmoxVersion>('/version')
  }

  getNodes(): Promise<ProxmoxNode[]> {
    return this.get<ProxmoxNode[]>('/nodes')
  }
}
