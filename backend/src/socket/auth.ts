export function getSocketUserId(
  session: { userId?: string } | undefined,
): string | null {
  const userId = session?.userId
  return typeof userId === 'string' && userId.trim().length > 0
    ? userId
    : null
}
