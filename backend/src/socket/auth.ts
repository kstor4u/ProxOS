export function getSocketUserId(
  session: { userId?: string } | undefined,
): string | null {
  const userId = session?.userId
  return typeof userId === 'string' && userId.trim().length > 0
    ? userId
    : null
}


export async function hasActiveSocketUser(
  userId: string,
  exists: (id: string) => Promise<unknown>,
): Promise<boolean> {
  return Boolean(await exists(userId))
}
