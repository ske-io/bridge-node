import assert from 'node:assert/strict';
import { test } from 'node:test';

import { databasePreparedStatements, prismaDatabaseUrl } from '@ske-io/bridge';

import { PLATFORM, useEnv } from './helpers.ts';

test('prepared statements are off only when the platform says so', () => {
  useEnv({ ...PLATFORM, SKE_DATABASE_PREPARED_STATEMENTS: undefined });
  assert.equal(databasePreparedStatements(), true, 'unset');

  for (const value of ['false', '0', 'off', 'no', ' FALSE ', 'Off']) {
    process.env.SKE_DATABASE_PREPARED_STATEMENTS = value;
    assert.equal(databasePreparedStatements(), false, value);
  }
  for (const value of ['true', '1', 'on', 'yes', '', 'maybe']) {
    process.env.SKE_DATABASE_PREPARED_STATEMENTS = value;
    assert.equal(databasePreparedStatements(), true, value);
  }
});

test("Prisma's URL gets pgbouncer=true when prepared statements are off", () => {
  useEnv({ ...PLATFORM, SKE_DATABASE_PREPARED_STATEMENTS: 'false', DATABASE_URL: 'postgresql://u:p%40@h:6543/db?sslmode=require' });
  assert.equal(prismaDatabaseUrl(), 'postgresql://u:p%40@h:6543/db?sslmode=require&pgbouncer=true');
  assert.equal(prismaDatabaseUrl('postgres://u:p@h/db'), 'postgres://u:p@h/db?pgbouncer=true');
  assert.equal(prismaDatabaseUrl('postgres://u:p@h/db?'), 'postgres://u:p@h/db?pgbouncer=true');
  assert.equal(prismaDatabaseUrl('postgres://u:p@h/db?a=1#x'), 'postgres://u:p@h/db?a=1&pgbouncer=true#x');
  assert.equal(prismaDatabaseUrl('postgres://u:p@h/db?pgbouncer=false'), 'postgres://u:p@h/db?pgbouncer=false');
});

test("Prisma's URL is unchanged when prepared statements are on", () => {
  useEnv({ ...PLATFORM, SKE_DATABASE_PREPARED_STATEMENTS: undefined, DATABASE_URL: 'postgresql://u:p%40@h:5432/db?sslmode=require' });
  assert.equal(prismaDatabaseUrl(), 'postgresql://u:p%40@h:5432/db?sslmode=require');
});

test("Prisma's URL checks the certificate in the engine's terms", () => {
  const ca = '/opt/ske/certificates/connectors/provider.pem';
  useEnv({ ...PLATFORM, SKE_DATABASE_PREPARED_STATEMENTS: undefined, DATABASE_URL: `postgresql://u:p%40@h:5432/db?sslmode=verify-full&sslrootcert=${ca}` });
  assert.equal(prismaDatabaseUrl(), `postgresql://u:p%40@h:5432/db?sslmode=require&sslcert=${ca}&sslaccept=strict`);
  assert.equal(
    prismaDatabaseUrl(`postgresql://u:p@h:6543/db?sslrootcert=${ca}&connect_timeout=5&sslmode=verify-ca#x`),
    `postgresql://u:p@h:6543/db?connect_timeout=5&sslmode=require&sslcert=${ca}&sslaccept=strict#x`,
  );
  assert.equal(prismaDatabaseUrl(`postgresql://u:p@h/db?sslmode=require&sslrootcert=${ca}`), `postgresql://u:p@h/db?sslmode=require&sslrootcert=${ca}`);
  assert.equal(prismaDatabaseUrl('postgresql://u:p@h/db?sslmode=verify-full&sslrootcert=a.pem&sslcert=b.pem'), 'postgresql://u:p@h/db?sslmode=verify-full&sslrootcert=a.pem&sslcert=b.pem');

  process.env.SKE_DATABASE_PREPARED_STATEMENTS = 'false';
  assert.equal(prismaDatabaseUrl(), `postgresql://u:p%40@h:5432/db?sslmode=require&sslcert=${ca}&sslaccept=strict&pgbouncer=true`);
});

test('without a URL there is no Prisma URL', () => {
  useEnv({ SKE_DATABASE_PREPARED_STATEMENTS: 'false', DATABASE_URL: undefined });
  assert.equal(prismaDatabaseUrl(), undefined);
});
