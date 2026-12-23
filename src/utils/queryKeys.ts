/**
 * Centralized Query Key Factory
 *
 * Provides type-safe, standardized query keys for React Query.
 *
 * Benefits:
 * - Prevents typos and accidental cache collisions
 * - Makes invalidation patterns discoverable
 * - Enables refactoring with type safety
 * - Documents all query keys in one place
 *
 * Usage:
 * ```typescript
 * useQuery({
 *   queryKey: queryKeys.weather.current(lat, lng),
 *   queryFn: () => fetchWeather(lat, lng),
 * });
 * ```
 */

export const queryKeys = {
  /**
   * Alert-related queries
   */
  alerts: {
    all: ['alerts', 'all'] as const,
    bySource: (source: string) => ['alerts', 'source', source] as const,
    summary: (hash: string) => ['alerts', 'summary', hash] as const,
  },

  /**
   * Traffic camera queries
   */
  cameras: {
    bySource: (source: string) => ['cameras', source] as const,
  },

  /**
   * Weather-related queries
   */
  weather: {
    current: (lat: number, lng: number) => ['weather', 'current', lat, lng] as const,
    airQuality: (lat: number, lng: number) => ['weather', 'airQuality', lat, lng] as const,
    pollen: (lat: number, lng: number) => ['weather', 'pollen', lat, lng] as const,
    summary: (hash: string) => ['weather', 'summary', hash] as const,
  },

  /**
   * News queries
   */
  news: {
    charlotteParsed: () => ['news', 'charlotteParsed'] as const,
  },

  /**
   * HERE Traffic flow queries
   */
  hereFlow: {
    all: ['hereFlow', 'all'] as const,
    route: (routeId: string) => ['hereFlow', 'route', routeId] as const,
  },

  /**
   * CATS Twitter service alert queries
   */
  cats: {
    twitter: ['cats', 'twitter'] as const,
  },

  /**
   * LYNX Transit (Blue Line 501 + Gold Line 510) queries
   */
  transit: {
    vehiclePositions: ['transit', 'vehiclePositions'] as const,
  },
} as const;

/**
 * Type helpers for query key inference
 */
export type QueryKeys = typeof queryKeys;
export type AlertsKeys = QueryKeys['alerts'];
export type WeatherKeys = QueryKeys['weather'];
export type NewsKeys = QueryKeys['news'];
export type HereFlowKeys = QueryKeys['hereFlow'];
export type CatsKeys = QueryKeys['cats'];
export type TransitKeys = QueryKeys['transit'];
