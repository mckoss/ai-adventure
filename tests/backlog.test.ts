import { afterAll, beforeAll, expect, it } from 'vitest';
import { createServer, type ViteDevServer } from 'vite';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { artBacklog } from '../scripts/art-backlog';

let root: string, server: ViteDevServer, base: string;
const image = Buffer.from('test image bytes');
const hash = createHash('sha1').update(`blob ${image.length}\0`).update(image).digest('hex');
const entry = { scene: '8-open', room: 8, state: 1, action: 'regenerate', source: hash, instructions: 'Keep the stonework. Widen the opening.' };
const send = (method: string, body: unknown, scene = '8-open', headers = {}) => fetch(base + scene, {
  method, headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body),
});
beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'adventure-backlog-'));
  await mkdir(join(root, 'public/rooms'), { recursive: true });
  await writeFile(join(root, 'public/rooms/8-open.webp'), image);
  server = await createServer({ configFile: false, root, base: '/ai-adventure/', plugins: [artBacklog()], server: { port: 0, host: '127.0.0.1' } });
  await server.listen();
  base = server.resolvedUrls!.local[0] + '__backlog/';
});
afterAll(async () => { await server?.close(); if (root) await rm(root, { recursive: true, force: true }); });
it('persists editable requests and exact sources, rejects stale writes, and removes requests', async () => {
  expect(await (await fetch(base + 'index.json')).json()).toEqual([]);
  const result = await send('PUT', { entry, expectedUpdatedAt: null });
  expect(result.status).toBe(200);
  const saved = await result.json();
  expect(JSON.parse(await readFile(join(root, 'art-backlog/8-open.json'), 'utf8'))).toEqual(saved);
  expect(await readFile(join(root, 'art-backlog/sources', hash + '.webp'))).toEqual(image);
  expect((await send('PUT', { entry, expectedUpdatedAt: null })).status).toBe(409);
  expect((await send('DELETE', { expectedUpdatedAt: null })).status).toBe(409);
  const update = await send('PUT', { entry: { ...entry, action: 'revert' }, expectedUpdatedAt: saved.updatedAt });
  expect(update.status).toBe(200);
  const updated = await update.json();
  expect(await (await fetch(base + 'index.json')).json()).toEqual([updated]);
  expect((await send('DELETE', { expectedUpdatedAt: updated.updatedAt })).status).toBe(200);
  expect(await (await fetch(base + 'index.json')).json()).toEqual([]);
});
it('rejects cross-origin writes, invalid entries, and arbitrary paths', async () => {
  expect((await send('PUT', { entry, expectedUpdatedAt: null }, '8-open', { Origin: 'https://example.com' })).status).toBe(403);
  expect((await send('PUT', { entry: { ...entry, source: '../../API-TOKEN' }, expectedUpdatedAt: null })).status).toBe(400);
  expect((await send('PUT', { entry, expectedUpdatedAt: null }, '%2e%2e%2fAPI-TOKEN')).status).toBe(400);
});
