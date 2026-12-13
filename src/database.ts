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
 * and earlier) needs it, or undefined when there is no URL:
 *
 * - `pgbouncer=true` added when databasePreparedStatements() is false, so
 *   the engine stops naming its statements (kept when the URL sets
 *   `pgbouncer`).
 * - The certificate check the platform writes for a database whose
 *   certificate a private authority signs, `sslmode=verify-full` with
 *   `sslrootcert=<file>`, in the engine's terms:
 *   `sslmode=require&sslcert=<file>&sslaccept=strict`. The engine ignores
 *   `sslrootcert`, and would connect without checking the certificate.
 *
 * Any other URL is returned unchanged, including `verify-full` without
 * `sslrootcert`, or with an `sslcert` of the application's own: with those
 * the engine checks no certificate.
 *
 *     const prisma = new PrismaClient({ datasourceUrl: prismaDatabaseUrl() });
 *
 * Prisma's CLI (`prisma migrate deploy`) reads the schema's
 * `env("DATABASE_URL")`, so run it with the URL `ske-bridge prisma-url`
 * prints. These settings are Prisma's own: another driver would send them
 * to the server, which refuses them.
 */
export function prismaDatabaseUrl(url: string | undefined = env('DATABASE_URL')): string | undefined {
  if (url === undefined || url === '') {
    return url;
  }

  const hash = url.indexOf('#');
  const withoutFragment = hash === -1 ? url : url.slice(0, hash);
  const fragment = hash === -1 ? '' : url.slice(hash);
  const question = withoutFragment.indexOf('?');
  const base = question === -1 ? withoutFragment : withoutFragment.slice(0, question);
  // Each setting as written, so the ones left alone keep their encoding.
  const settings = question === -1 ? [] : withoutFragment.slice(question + 1).split('&').filter((setting) => setting !== '');
  const value = (key: string): string | undefined => {
    const setting = settings.find((s) => settingName(s) === key);
    return setting === undefined ? undefined : setting.slice(setting.indexOf('=') + 1);
  };

  let prismaSettings = settings;
  const rootCert = value('sslrootcert');
  if (rootCert !== undefined && value('sslmode') === 'verify-full' && value('sslcert') === undefined) {
    const libpqOnly = ['sslmode', 'sslrootcert', 'sslaccept'];
    prismaSettings = [
      ...settings.filter((s) => !libpqOnly.includes(settingName(s))),
      'sslmode=require',
      `sslcert=${rootCert}`,
      'sslaccept=strict',
    ];
  }
  if (!databasePreparedStatements() && value('pgbouncer') === undefined) {
    prismaSettings = [...prismaSettings, 'pgbouncer=true'];
  }

  return prismaSettings === settings ? url : `${base}?${prismaSettings.join('&')}${fragment}`;
}

/** The name of one `name=value` setting of a URL's query. */
function settingName(param: string): string {
  const name = param.split('=', 1)[0]!;
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}
