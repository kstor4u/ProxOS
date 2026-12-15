import dbus, { type DBusInterface } from 'dbus-native'
import { isIPv4, isIPv6 } from 'node:net'

const SERVICE = 'org.freedesktop.NetworkManager'
const ROOT_PATH = '/org/freedesktop/NetworkManager'
const DEVICE_IFACE = 'org.freedesktop.NetworkManager.Device'
const IP4_IFACE = 'org.freedesktop.NetworkManager.IP4Config'
const IP6_IFACE = 'org.freedesktop.NetworkManager.IP6Config'

export type HostNetworkState = 'unknown' | 'asleep' | 'disconnected' | 'connecting' | 'connected-local' | 'connected-site' | 'connected-global'
export type HostConnectivity = 'unknown' | 'none' | 'portal' | 'limited' | 'full'
export type HostDeviceState = 'unknown' | 'unmanaged' | 'unavailable' | 'disconnected' | 'prepare' | 'config' | 'ip-config' | 'ip-check' | 'secondaries' | 'activated' | 'deactivating' | 'failed'

export interface HostNetworkInterface {
  name: string
  kind: 'ethernet' | 'wifi' | 'other'
  state: HostDeviceState
  addresses: string[]
}

export interface HostNetworkStatus {
  apiVersion: 1
  available: boolean
  partial: boolean
  reason?: 'unsupported-platform' | 'network-manager-unavailable'
  observedAt: string
  networkManager?: { version: string | null; state: HostNetworkState; connectivity: HostConnectivity }
  interfaces: HostNetworkInterface[]
}

interface NetworkManagerRoot extends DBusInterface {
  GetDevices(): Promise<string[]>
}

interface ReadableProperties {
  $readAllProps(): PromiseLike<Record<string, unknown>>
  $readProp(name: string): PromiseLike<unknown>
}

export interface ReadOnlyBus {
  connection: { on(event: string, listener: (...args: unknown[]) => void): unknown }
  getInterface<T = DBusInterface>(service: string, path: string, interfaceName: string): PromiseLike<T & DBusInterface>
  close(): PromiseLike<void>
}

export type BusFactory = () => ReadOnlyBus

const objectPathPattern = /^\/(?:[A-Za-z0-9_]+(?:\/[A-Za-z0-9_]+)*)?$/
const interfaceNamePattern = /^[A-Za-z0-9_.:-]{1,64}$/

const stateNames: Record<number, HostNetworkState> = {
  10: 'asleep', 20: 'disconnected', 30: 'disconnected', 40: 'connecting', 50: 'connected-local', 60: 'connected-site', 70: 'connected-global',
}
const connectivityNames: Record<number, HostConnectivity> = { 0: 'unknown', 1: 'none', 2: 'portal', 3: 'limited', 4: 'full' }
const deviceStateNames: Record<number, HostDeviceState> = {
  10: 'unmanaged', 20: 'unavailable', 30: 'disconnected', 40: 'prepare', 50: 'config', 60: 'ip-config', 70: 'ip-check', 80: 'secondaries', 100: 'activated', 110: 'deactivating', 120: 'failed',
}

function finiteEnum<T extends string>(value: unknown, names: Record<number, T>): T {
  return typeof value === 'number' && Number.isInteger(value) ? names[value] ?? 'unknown' as T : 'unknown' as T
}

function safeText(value: unknown, maxLength: number): string | null {
  return typeof value === 'string' && value.length <= maxLength ? value : null
}

function interfaceKind(value: unknown): HostNetworkInterface['kind'] {
  if (value === 1) return 'ethernet'
  if (value === 2) return 'wifi'
  return 'other'
}

function createSystemBus(): ReadOnlyBus {
  return dbus.createClient({ socket: '/run/dbus/system_bus_socket', timeout: 1_500, maxMessageSize: 64 * 1024 }) as unknown as ReadOnlyBus
}

function objectPath(value: unknown): string | null {
  return typeof value === 'string' && objectPathPattern.test(value) ? value : null
}

async function readAddresses(bus: ReadOnlyBus, ipv4Path: unknown, ipv6Path: unknown): Promise<{ addresses: string[]; partial: boolean }> {
  const addresses: string[] = []
  let partial = false
  for (const [property, iface, valid] of [
    [ipv4Path, IP4_IFACE, isIPv4],
    [ipv6Path, IP6_IFACE, isIPv6],
  ] as const) {
    const path = objectPath(property)
    if (property === undefined || property === null || property === '/') continue
    if (!path) { partial = true; continue }
    if (path === '/') continue
    try {
      const config = await bus.getInterface<ReadableProperties>(SERVICE, path, iface)
      const entries = dbus.toPlain<unknown>(await config.$readProp('AddressData'))
      if (!Array.isArray(entries)) { partial = true; continue }
      if (entries.length > 16) partial = true
      for (const entry of entries.slice(0, 16)) {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) { partial = true; continue }
        const address = safeText((entry as Record<string, unknown>).address, 64)
        if (address && valid(address) && !addresses.includes(address)) addresses.push(address)
        else partial = true
      }
    } catch {
      // Address details are optional; device state remains useful on older or partial NetworkManager implementations.
      partial = true
    }
  }
  return { addresses, partial }
}

export class NetworkManagerReader {
  constructor(
    private readonly busFactory: BusFactory = createSystemBus,
    private readonly platform: NodeJS.Platform = process.platform,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async readStatus(): Promise<HostNetworkStatus> {
    const observedAt = this.now().toISOString()
    if (this.platform !== 'linux') {
      return { apiVersion: 1, available: false, partial: false, reason: 'unsupported-platform', observedAt, interfaces: [] }
    }

    let bus: ReadOnlyBus | undefined
    try {
      bus = this.busFactory()
      bus.connection.on('error', () => undefined)
      const manager = await bus.getInterface<NetworkManagerRoot & ReadableProperties>(SERVICE, ROOT_PATH, SERVICE)
      const [version, managerState, connectivity, paths] = await Promise.all([
        manager.$readProp('Version'), manager.$readProp('State'), manager.$readProp('Connectivity'), manager.GetDevices(),
      ])
      if (!Array.isArray(paths) || paths.length > 128) throw new Error('invalid-device-list')

      const interfaces: HostNetworkInterface[] = []
      let partial = false
      for (const path of paths) {
        if (!objectPath(path) || path === '/') { partial = true; continue }
        try {
          const device = await bus.getInterface<ReadableProperties>(SERVICE, path, DEVICE_IFACE)
          const [nameValue, deviceType, deviceState, ipv4Path, ipv6Path] = await Promise.all([
            device.$readProp('Interface'), device.$readProp('DeviceType'), device.$readProp('State'),
            device.$readProp('Ip4Config'), device.$readProp('Ip6Config'),
          ])
          const name = safeText(nameValue, 64)
          if (!name || !interfaceNamePattern.test(name)) { partial = true; continue }
          const addressResult = await readAddresses(bus, ipv4Path, ipv6Path)
          partial ||= addressResult.partial
          interfaces.push({
            name,
            kind: interfaceKind(deviceType),
            state: finiteEnum(deviceState, deviceStateNames),
            addresses: addressResult.addresses,
          })
        } catch {
          // Skip one stale device instead of failing the entire read-only snapshot.
          partial = true
        }
      }

      return {
        apiVersion: 1,
        available: true,
        partial,
        observedAt,
        networkManager: {
          version: safeText(version, 64),
          state: finiteEnum(managerState, stateNames),
          connectivity: finiteEnum(connectivity, connectivityNames),
        },
        interfaces: interfaces.slice(0, 128),
      }
    } catch {
      return { apiVersion: 1, available: false, partial: false, reason: 'network-manager-unavailable', observedAt, interfaces: [] }
    } finally {
      if (bus) await Promise.resolve(bus.close()).catch(() => undefined)
    }
  }
}
