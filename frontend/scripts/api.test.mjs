import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import { apiPath } from '../proxy.mjs';

const source = await readFile(new URL('../src/app/api.ts', import.meta.url), 'utf8');
let version = 0;
async function client() {
  globalThis.window = new EventTarget();
  const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } });
  return import(`data:text/javascript;base64,${Buffer.from(outputText + `\n// ${version++}`).toString('base64')}`);
}
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

test('refresh rate limits and interrupted profile requests have distinct messages', async () => {
  const { refreshSession, ApiError, errorMessage } = await client();
  globalThis.fetch = async () => reply({ error: 'too_many_requests' }, 429);
  await assert.rejects(refreshSession(), e => e.status === 429 && errorMessage(e).includes('minute'));
  assert.match(errorMessage(new ApiError(503, 'profile_unavailable')), /profil interrompue/);
});

test('parallel protected requests share one refresh and carry the bearer token', async () => {
  const { api } = await client();
  let refreshes = 0, requests = 0;
  globalThis.fetch = async (url, options) => {
    assert.equal(options.credentials, 'same-origin');
    if (url === '/auth/refresh') { refreshes++; await new Promise(r => setTimeout(r, 5)); return reply({ userId: 'guest', accessToken: 'test-token' }); }
    assert.equal(options.headers.Authorization, 'Bearer test-token');
    assert.ok(url.startsWith('/api/')); requests++;
    return reply({ ok: true });
  };
  await Promise.all([api('/me'), api('/me/profile'), api('/me/meals')]);
  assert.equal(refreshes, 1); assert.equal(requests, 3);
});
test('public catalogue keeps preview access without sending a PlateMate token', async () => {
  const { publicApi } = await client();
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/api/public/explorer?limit=1');
    assert.equal(options.credentials, 'same-origin');
    assert.equal(new Headers(options.headers).has('Authorization'), false);
    return reply({ items: [] });
  };
  assert.deepEqual(await publicApi('/public/explorer?limit=1'), { items: [] });
  await assert.rejects(publicApi('/me'), /Invalid public API path/);
});
test('expired access token is renewed once and request retried', async () => {
  const { api } = await client();
  let refreshes = 0, calls = 0;
  globalThis.fetch = async url => url === '/auth/refresh' ? reply({ userId: 'guest', accessToken: `token-${++refreshes}` }) : ++calls === 1 ? reply({ error: 'expired' }, 401) : reply({ id: 'user' });
  assert.deepEqual(await api('/me'), { id: 'user' });
  assert.equal(refreshes, 2); assert.equal(calls, 2);
});
test('a different account in another tab cannot receive a retried profile update', async () => {
  const { api, json, refreshSession } = await client();
  let userId = 'guest', ended = 0;
  const attempts = [];
  window.addEventListener('session-ended', () => ended++);
  globalThis.fetch = async (url, options) => {
    if (url === '/auth/refresh') return reply({ userId, accessToken: userId + '-token' });
    attempts.push([url, options.method, options.headers.Authorization]);
    return reply({ error: 'invalid_session' }, 401);
  };
  await refreshSession();
  userId = 'host';
  const save = () => api('/me/profile', json('PUT', { firstName: 'Léa' }));
  await assert.rejects(save(), { status: 401 });
  await assert.rejects(save(), { status: 401 });
  assert.equal(ended, 1);
  assert.deepEqual(attempts, [['/api/me/profile', 'PUT', 'Bearer guest-token']]);
});
test('late 401 after another account starts cannot replay the previous write', async () => {
  const { api, clearSession, json, refreshSession } = await client();
  let userId = 'guest', finish, writes = 0;
  globalThis.fetch = async url => {
    if (url === '/auth/refresh') return reply({ userId, accessToken: userId + '-token' });
    if (++writes === 1) return new Promise(resolve => { finish = resolve; });
    return reply({ ok: true });
  };
  await refreshSession();
  const pending = api('/bookings', json('POST', { partySize: 1 }));
  clearSession();
  userId = 'host';
  await refreshSession();
  finish(reply({ error: 'invalid_session' }, 401));
  await assert.rejects(pending, { status: 401 });
  assert.equal(writes, 1);
});
test('missing session rejects without calling a protected endpoint', async () => {
  const { api, ApiError } = await client();
  let calls = 0, ended = 0;
  window.addEventListener('session-ended', () => ended++);
  globalThis.fetch = async url => { assert.equal(url, '/auth/refresh'); calls++; return reply({}, 401); };
  await assert.rejects(api('/me'), e => e instanceof ApiError && e.status === 401);
  assert.equal(calls, 1); assert.equal(ended, 1);
});
test('server validation errors do not retry mutations or clear a session', async () => {
  const { api, json } = await client();
  let writes = 0;
  globalThis.fetch = async (url, options) => {
    if (url === '/auth/refresh') return reply({ userId: 'guest', accessToken: 'test-token' });
    assert.equal(options.method, 'PUT'); assert.deepEqual(JSON.parse(options.body), { firstName: '' });
    writes++; return reply({ error: 'invalid_input' }, 422);
  };
  await assert.rejects(api('/me/profile', json('PUT', { firstName: '' })), e => e.code === 'invalid_input');
  assert.equal(writes, 1);
});
test('outage is distinct from an unauthenticated session and refresh can recover', async () => {
  const { refreshSession } = await client();
  globalThis.fetch = async () => reply({}, 502);
  await assert.rejects(refreshSession(), e => e.status === 502);
  globalThis.fetch = async () => reply({ userId: 'guest', accessToken: 'recovered' });
  assert.equal(await refreshSession(), true);
});
test('logout clears session and handles an empty 204 response', async () => {
  const { api, clearSession } = await client();
  let refreshes = 0;
  globalThis.fetch = async url => url === '/auth/refresh' ? (++refreshes === 1 ? reply({ userId: 'guest', accessToken: 'test-token' }) : reply({}, 401)) : new Response(null, { status: 204 });
  assert.equal(await api('/auth/logout', { method: 'POST' }), undefined);
  clearSession();
  await assert.rejects(api('/me'), e => e.status === 401);
});
test('late refresh cannot restore a cleared session', async () => {
  const { refreshSession, clearSession } = await client();
  let finish;
  globalThis.fetch = () => new Promise(resolve => { finish = resolve; });
  const pending = refreshSession(); clearSession(); finish(reply({ userId: 'guest', accessToken: 'stale' }));
  assert.equal(await pending, false);
});
test('proxy preserves authentication cookie paths, API queries and static assets', () => {
  assert.equal(apiPath('/auth/callback?code=abc&state=xyz'), '/auth/callback?code=abc&state=xyz');
  assert.equal(apiPath('/auth/refresh'), '/auth/refresh');
  assert.equal(apiPath('/api/me/meals?view=host'), '/me/meals?view=host');
  assert.equal(apiPath('/assets/app.js'), null);
  assert.equal(apiPath('/authenticate'), null);
});
