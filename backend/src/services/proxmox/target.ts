import { isIP } from 'node:net'

export class ProxmoxTargetError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ProxmoxTargetError'
  }
}

interface Ipv4Range {
  network: number
  mask: number
}

function ipv4ToNumber(address: string): number | null {
  if (isIP(address) !== 4) return null
  const parts = address.split('.').map(Number)
  return (((parts[0] * 256 + parts[1]) * 256 + parts[2]) * 256 + parts[3]) >>> 0
}

function parseCidr(value: string): Ipv4Range | null {
  const [address, prefixText, extra] = value.trim().split('/')
  if (!address || extra !== undefined) return null
  const ip = ipv4ToNumber(address)
  if (ip === null) return null
  const prefix = prefixText === undefined ? 32 : Number(prefixText)
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) return null
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0
  return { network: (ip & mask) >>> 0, mask }
}

export function isValidIpv4Cidr(value: string): boolean {
  return parseCidr(value) !== null
}

function isInRange(address: number, cidr: string): boolean {
  const range = parseCidr(cidr)
  return range !== null && ((address & range.mask) >>> 0) === range.network
}

const blockedRanges = [
  '0.0.0.0/8',
  '100.64.0.0/10',
  '127.0.0.0/8',
  '169.254.0.0/16',
  '192.0.0.0/24',
  '192.0.2.0/24',
  '198.18.0.0/15',
  '198.51.100.0/24',
  '203.0.113.0/24',
  '224.0.0.0/4',
  '240.0.0.0/4',
]

export function validateProxmoxBaseUrl(value: string, allowedCidrs: string[]): string {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new ProxmoxTargetError('URL Proxmox invalide.')
  }

  if (url.protocol !== 'https:') {
    throw new ProxmoxTargetError('La connexion Proxmox exige HTTPS.')
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new ProxmoxTargetError('La base URL ne doit contenir ni identifiants, ni paramètres, ni fragment.')
  }
  if (url.pathname !== '/' && url.pathname !== '') {
    throw new ProxmoxTargetError('La base URL doit désigner la racine du serveur Proxmox.')
  }
  if (url.port !== '8006') {
    throw new ProxmoxTargetError('Le port Proxmox autorisé est obligatoirement 8006.')
  }

  const address = ipv4ToNumber(url.hostname)
  if (address === null) {
    throw new ProxmoxTargetError('Seules les adresses IPv4 littérales sont autorisées. Les noms DNS et IPv6 sont refusés.')
  }
  if (blockedRanges.some((range) => isInRange(address, range))) {
    throw new ProxmoxTargetError('Cette adresse IPv4 appartient à une plage réseau réservée ou non routable.')
  }

  const ranges = allowedCidrs.map(parseCidr)
  if (ranges.length === 0 || !ranges.some((range) =>
    range !== null && ((address & range.mask) >>> 0) === range.network,
  )) {
    throw new ProxmoxTargetError('Cette adresse ne fait partie d’aucune plage PROXMOX_ALLOWED_CIDRS autorisée.')
  }

  return url.origin
}
