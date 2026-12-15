import { describe, expect, it } from 'vitest'
import { parseTelegramCommand } from './commands.js'

describe('Telegram command parsing', () => {
  it('parses commands and arguments', () => {
    expect(parseTelegramCommand('/status 507f1f77bcf86cd799439011')).toEqual({
      command: '/status',
      args: ['507f1f77bcf86cd799439011'],
    })
  })

  it('removes an optional bot username and normalizes command casing', () => {
    expect(parseTelegramCommand('/VMS@ProxOSBot server-1')).toEqual({
      command: '/vms',
      args: ['server-1'],
    })
  })

  it('handles empty input safely', () => {
    expect(parseTelegramCommand('')).toEqual({ command: '', args: [] })
  })
})
