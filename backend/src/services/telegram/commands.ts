export function parseTelegramCommand(text: string): { command: string; args: string[] } {
  const [rawCommand = '', ...args] = text.trim().split(/\s+/)
  return { command: rawCommand.split('@')[0]?.toLowerCase() ?? '', args }
}
