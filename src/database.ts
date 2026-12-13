/**
 * The database's prepared statements.
 *
 * When the environment's database is reached through a transaction pooler,
 * the platform sets `SKE_DATABASE_PREPARED_STATEMENTS=false`. The pooler runs
 * each transaction on any of its server connections, so a statement prepared
 * under a name on one is missing on the next. Each driver has its own
 * setting for this, and a setting one driver reads from the URL another
 * sends to the server, which refuses it, so the platform leaves
 * `DATABASE_URL` as it is and these helpers give each driver its own.
 */

import { env } from './env.js';

/**
 * Whether the database lets the application keep named prepared statements:
 * false when `SKE_DATABASE_PREPARED_STATEMENTS` is `false`, `0`, `off` or
 * `no` (any case), true when it is unset, empty or anything else. It is
 * postgres.js's (and Drizzle's on postgres.js) `prepare` option:
 *
 *     const sql = postgres(process.env.DATABASE_URL, { prepare: databasePreparedStatements() });
 */
export function databasePreparedStatements(): boolean {
  const value = env('SKE_DATABASE_PREPARED_STATEMENTS')?.trim().toLowerCase();
  return !(value === 'false' || value === '0' || value === 'off' || value === 'no');
}

/**
 * `url` (by default `DATABASE_URL`) as Prisma's own query engine (Prisma 6
 * and earlier) needs it: with `pgbouncer=true` added when
 * databasePreparedStatements() is false, so the engine stops naming its
 * statements. Otherwise, and when the URL already sets `pgbouncer`, it is
 * returned unchanged; undefined when there is no URL.
 *
 *     const prisma = new PrismaClient({ datasourceUrl: prismaDatabaseUrl() });
 *
 * The setting is Prisma's own: another driver would send it to the server,
 * which refuses it.
 */
export function prismaDatabaseUrl(url: string | undefined = env('DATABASE_URL')): string | undefined {
  if (url === undefined || url === '' || databasePreparedStatements()) {
    return url;
  }

  const hash = url.indexOf('#');
  const rest = hash === -1 ? url : url.slice(0, hash);
  const fragment = hash === -1 ? '' : url.slice(hash);
  const question = rest.indexOf('?');
  const query = question === -1 ? undefined : rest.slice(question + 1);

  if (query !== undefined && new URLSearchParams(query).has('pgbouncer')) {
    return url;
  }

  const separator = query === undefined ? '?' : query === '' || query.endsWith('&') ? '' : '&';
  return `${rest}${separator}pgbouncer=true${fragment}`;
}
