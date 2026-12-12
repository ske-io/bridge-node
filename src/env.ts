/**
 * Reads the variables the platform sets.
 *
 * The web server, a command and a scheduled run all inherit the process
 * environment, and `process.env` is that environment, so nothing is copied
 * anywhere before the application loads its configuration. Dotenv loaders
 * (`dotenv`, `node --env-file`, `@nestjs/config`) leave a variable that is
 * already set alone unless told to override it, so a `.env` file in the image
 * cannot replace what the platform set.
 */

/** One variable, or undefined when it is unset or empty. */
export function env(key: string): string | undefined {
  const value = process.env[key];
  return value === undefined || value === '' ? undefined : value;
}

/**
 * Whether this process runs on the platform rather than on a developer's
 * machine. Off the platform the package changes nothing.
 */
export function onPlatform(): boolean {
  return env('SKE_PROJECT_TYPE') !== undefined || env('SKE_ENVIRONMENT') !== undefined;
}

/**
 * The prefix for this environment's cache keys, ending in a colon, or `''`
 * when the platform sets none: on an environment that is not a preview or a
 * clone, and off the platform.
 *
 * An environment copied from another (a preview, a clone) shares its cache
 * store, so its keys need their own prefix to stay apart from the source's.
 * The platform sets it as `SKE_CACHE_PREFIX`; hand it to the cache's own
 * client:
 *
 *     const cacheRedis = new Redis(url, { keyPrefix: cachePrefix() })
 */
export function cachePrefix(): string {
  return env('SKE_CACHE_PREFIX') ?? '';
}

/**
 * The secret to sign sessions, cookies and tokens with: `APP_SECRET`, or
 * undefined when it is unset (on a developer's machine, unless set there).
 *
 * The platform sets a random one in every new environment, keeping one set
 * by hand, and a fresh one in every preview and clone, so what the source
 * environment signed is not accepted there.
 *
 * Refuse to start without one rather than sign with a fixed value:
 *
 *     const secret = appSecret();
 *     if (secret === undefined) throw new Error('APP_SECRET is not set');
 */
export function appSecret(): string | undefined {
  return env('APP_SECRET');
}
