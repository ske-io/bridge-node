/**
 * The platform's internal routes, independent of any framework.
 *
 * Every integration hands `/__ske/*` requests here before the framework's
 * routing, middleware and hooks see them: a login requirement, CSRF
 * protection or a host check has nothing to say about a request the platform
 * built for itself.
 *
 * - `GET`/`HEAD /__ske/health` is the readiness route the platform probes
 *   before it sends traffic. It is the one route outside traffic may reach.
 * - `POST /__ske/queue` runs delivered jobs and reports one outcome per
 *   message (see the queue runner). It answers only the platform's own
 *   requests (see isInternal).
 *
 * Anything else under the prefix is answered 404. The platform runs commands
 * and the scheduler as processes, so neither has a route.
 */

import { env } from './env.js';
import { bridgeLog, exceptionRecord } from './logging.js';
import { safeEqual } from './maintenance.js';
import { runBatch, type QueueOptions, type QueueRecord } from './queue/runner.js';

export const PREFIX = '/__ske/';
export const HEALTH_PATH = '/__ske/health';
export const QUEUE_PATH = '/__ske/queue';
export const INTERNAL_HEADER = 'x-ske-internal';
export const INTERNAL_TOKEN_HEADER = 'x-ske-internal-token';

export interface Reply {
  readonly status: number;
  readonly body: Record<string, unknown>;
}

const NOT_FOUND: Reply = { status: 404, body: { error: 'not found' } };

/** Whether the path is one of the platform's. */
export function isInternalPath(path: string): boolean {
  return path === '/__ske' || path.startsWith(PREFIX);
}

/**
 * Whether a request is the platform's own: it carries the internal header
 * and the token the container's entry process put in `SKE_INTERNAL_TOKEN`.
 *
 * The entry process strips both headers from every request that arrives from
 * outside and refuses outside requests for `/__ske/*`, so this is the second
 * of two locks. It exists because the first lives in another process: if the
 * application is ever fronted by something else, this holds. The header's
 * value is public, so on its own it would let anyone in wherever the app runs
 * with the platform's variables copied; the token is made fresh for each
 * container and known only to it and the app.
 *
 * With no token in the environment no request is the platform's. The token
 * is read for each request rather than once, so it is whatever the process
 * environment holds now.
 */
export function isInternal(header: (name: string) => string | undefined): boolean {
  const expected = env('SKE_INTERNAL_TOKEN');
  const marker = header(INTERNAL_HEADER);
  const token = header(INTERNAL_TOKEN_HEADER);
  return expected !== undefined && marker !== undefined && token !== undefined && safeEqual(marker, 'true') && safeEqual(token, expected);
}

export async function answerInternal(
  method: string,
  path: string,
  internal: boolean,
  readBody: () => Promise<Buffer>,
): Promise<Reply> {
  if (path === HEALTH_PATH) {
    if (method !== 'GET' && method !== 'HEAD') {
      return { status: 405, body: { error: 'method not allowed' } };
    }
    return { status: 200, body: { status: 'ok' } };
  }

  // A request that is not the platform's is answered as though the route did
  // not exist, as the platform answers it: a caller learns nothing about it.
  if (!internal) {
    return NOT_FOUND;
  }

  if (path === QUEUE_PATH) {
    if (method !== 'POST') {
      return { status: 405, body: { error: 'method not allowed' } };
    }
    const received = Date.now();
    return queue(await readBody(), received);
  }

  return NOT_FOUND;
}

/**
 * Runs a batch. Anything but a 200 with outcomes tells the platform nothing
 * ran, and it delivers every message of the batch again.
 */
async function queue(body: Buffer, received: number): Promise<Reply> {
  let payload: unknown;
  try {
    payload = JSON.parse(body.length > 0 ? body.toString('utf8') : '{}');
  } catch {
    return { status: 400, body: { error: 'the queue payload is not JSON' } };
  }
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
    return { status: 400, body: { error: 'the queue payload is not an object' } };
  }

  const { records, options } = payload as { records?: unknown; options?: unknown };
  try {
    const outcomes = await runBatch(
      Array.isArray(records) ? (records as QueueRecord[]) : [],
      typeof options === 'object' && options !== null ? (options as QueueOptions) : {},
      received,
    );
    return { status: 200, body: { processed: outcomes.length, outcomes } };
  } catch (error) {
    bridgeLog.error('The queue cannot run jobs', { exception: exceptionRecord(error) });
    return { status: 500, body: { error: String(error) } };
  }
}
