export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.SUPABASE_URL && process.env.SUPABASE_SECRET_KEY) {
    const {startMediaWorker}=await import('./lib/featured-media.mjs');
    startMediaWorker();
  }
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.GSC_CLIENT_ID && process.env.GSC_CLIENT_SECRET && process.env.SEARCH_ANALYTICS_ENCRYPTION_KEY) {
    const {sync} = await import('./lib/search-analytics.mjs');
    if (!globalThis.searchAnalyticsTimer) {
      const check = () => sync().catch(() => console.warn('Search analytics background check failed'));
      globalThis.searchAnalyticsTimer = setInterval(check, 15 * 60 * 1000);
      globalThis.searchAnalyticsTimer.unref();
      void check();
    }
  }
}
