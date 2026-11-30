export function cacheKey(tenant: string, route: string): string {
  return `${tenant}:${route}`; // cache key
}
