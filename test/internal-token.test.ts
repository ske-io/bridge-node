import assert from 'node:assert/strict';
import { test } from 'node:test';

import { withBridge } from '@ske-io/bridge/http';

import { batch, INTERNAL_TOKEN, PLATFORM, serve, useEnv } from './helpers.ts';

const app = () => withBridge((_req, res) => res.end('app'));

/** Posts an empty batch with exactly `headers`; resolves to the status. */
async function queue(url: string, headers: Record<string, string>): Promise<number> {
  const response = await fetch(`${url}/__ske/queue`, { method: 'POST', headers, body: batch([]) });
  return response.status;
}

const MARKER = { 'x-ske-internal': 'true' };

test('the queue runs with the marker and the token the app was given', async () => {
  useEnv(PLATFORM);
  const url = await serve(app());
  assert.equal(await queue(url, { ...MARKER, 'x-ske-internal-token': INTERNAL_TOKEN }), 200);
});

test('the right marker with a wrong, wrong-length or missing token answers 404', async () => {
  useEnv(PLATFORM);
  const url = await serve(app());
  const sameLength = INTERNAL_TOKEN.slice(0, -1) + (INTERNAL_TOKEN.endsWith('x') ? 'y' : 'x');
  for (const token of [sameLength, 'short', `${INTERNAL_TOKEN}-longer`, '', `${INTERNAL_TOKEN}, ${INTERNAL_TOKEN}`]) {
    assert.equal(await queue(url, { ...MARKER, 'x-ske-internal-token': token }), 404, JSON.stringify(token));
  }
  assert.equal(await queue(url, MARKER), 404, 'no token header');
});

test('the token without the marker answers 404', async () => {
  useEnv(PLATFORM);
  const url = await serve(app());
  assert.equal(await queue(url, { 'x-ske-internal-token': INTERNAL_TOKEN }), 404);
  assert.equal(await queue(url, { 'x-ske-internal': 'false', 'x-ske-internal-token': INTERNAL_TOKEN }), 404);
});

test('with no token in the environment nothing is internal, even on the platform', async () => {
  useEnv({ ...PLATFORM, SKE_INTERNAL_TOKEN: undefined });
  const url = await serve(app());
  assert.equal(await queue(url, MARKER), 404, 'no token header');
  assert.equal(await queue(url, { ...MARKER, 'x-ske-internal-token': '' }), 404, 'empty token header');
  assert.equal(await queue(url, { ...MARKER, 'x-ske-internal-token': INTERNAL_TOKEN }), 404, 'some token header');
});

test('an empty token in the environment matches nothing, not even an empty header', async () => {
  useEnv({ ...PLATFORM, SKE_INTERNAL_TOKEN: '' });
  const url = await serve(app());
  assert.equal(await queue(url, MARKER), 404, 'no token header');
  assert.equal(await queue(url, { ...MARKER, 'x-ske-internal-token': '' }), 404, 'empty token header');
});

test('the token is read for each request, so a changed environment is honoured', async () => {
  useEnv(PLATFORM);
  const url = await serve(app());
  const headers = { ...MARKER, 'x-ske-internal-token': 'rotated-token' };
  assert.equal(await queue(url, headers), 404);
  process.env.SKE_INTERNAL_TOKEN = 'rotated-token';
  assert.equal(await queue(url, headers), 200);
});

test('maintenance lets in only requests with the marker and the token', async () => {
  useEnv({ ...PLATFORM, MAINTENANCE_MODE: 'true' });
  const url = await serve(app());
  const page = (headers: Record<string, string>) => fetch(`${url}/`, { headers }).then((response) => response.status);
  assert.equal(await page({ ...MARKER, 'x-ske-internal-token': INTERNAL_TOKEN }), 200);
  assert.equal(await page(MARKER), 503, 'no token header');
  assert.equal(await page({ ...MARKER, 'x-ske-internal-token': 'wrong' }), 503, 'wrong token');
  assert.equal(await page({ 'x-ske-internal-token': INTERNAL_TOKEN }), 503, 'no marker');

  process.env.SKE_INTERNAL_TOKEN = '';
  assert.equal(await page({ ...MARKER, 'x-ske-internal-token': '' }), 503, 'empty token in the environment');
  delete process.env.SKE_INTERNAL_TOKEN;
  assert.equal(await page({ ...MARKER, 'x-ske-internal-token': INTERNAL_TOKEN }), 503, 'no token in the environment');
});
