import assert from 'node:assert/strict';
import { test } from 'node:test';

import { appSecret, cachePrefix } from '@ske-io/bridge';

import { PLATFORM, useEnv } from './helpers.ts';

test("a preview or clone's cache prefix is the platform's", () => {
  useEnv({ ...PLATFORM, SKE_CACHE_PREFIX: 'shop-preview-12:cache:' });
  assert.equal(cachePrefix(), 'shop-preview-12:cache:');
});

test('without a prefix from the platform the cache prefix is empty', () => {
  useEnv({ ...PLATFORM, SKE_CACHE_PREFIX: '' });
  assert.equal(cachePrefix(), '');
});

test('off the platform the cache prefix is empty', () => {
  useEnv({ SKE_CACHE_PREFIX: undefined });
  assert.equal(cachePrefix(), '');
});

test("the app secret is the platform's APP_SECRET", () => {
  useEnv({ ...PLATFORM, APP_SECRET: 'c2VjcmV0LWZvci10aGUtcHJldmlldw==' });
  assert.equal(appSecret(), 'c2VjcmV0LWZvci10aGUtcHJldmlldw==');
});

test('off the platform the app secret is the APP_SECRET set there', () => {
  useEnv({ APP_SECRET: 'set-by-hand-locally' });
  assert.equal(appSecret(), 'set-by-hand-locally');
});

test('an empty APP_SECRET is no app secret', () => {
  useEnv({ APP_SECRET: '' });
  assert.equal(appSecret(), undefined);
});

test('an unset APP_SECRET is no app secret', () => {
  useEnv({ APP_SECRET: undefined });
  assert.equal(appSecret(), undefined);
});
