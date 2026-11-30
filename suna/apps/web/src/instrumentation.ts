export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    // Restore a server-side stream on a warm process or after a Render restart
    // when zero-touch Dhan credentials are configured.
    const { autoLogin, getCachedSession } = await import('./lib/dhan/autologin');
    const session = getCachedSession() || (await autoLogin());
    const { startDhanJournalBackfill } = await import('./lib/dhan/journal-backfill');
    startDhanJournalBackfill(session || undefined);
    const { startDhanServerFeed } = await import('./lib/dhan/server-market-feed');
    startDhanServerFeed(session || undefined);
    const { startDhanServerOrderFeed } = await import('./lib/dhan/server-order-feed');
    startDhanServerOrderFeed(session || undefined);
  }
}
