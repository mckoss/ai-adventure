import { afterAll, beforeAll, expect, it } from 'vitest';
import { createServer, type ViteDevServer } from 'vite';
import { mkdtemp, mkdir, readFile, rm, writeFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { artBacklog } from '../scripts/art-backlog';
import { objectAssets } from '../src/object-assets';
let root: string, server: ViteDevServer, base: string;
const image = Buffer.from('transparent object bytes');
const hash = createHash('sha1').update(`blob ${image.length}\0`).update(image).digest('hex');
const entry = { kind: 'object', object: 2, scene: 'lit', room: 3, state: 0, action: 'regenerate', source: hash, instructions: 'Keep transparent edges; warmer lantern glow.' };
const send = (method: string, body: unknown, asset = 'lit') => fetch(base + asset, {
  method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});
beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'adventure-object-backlog-'));
  await mkdir(join(root, 'public/items'), { recursive: true });
  await writeFile(join(root, 'public/items/lit.webp'), image);
  server = await createServer({ configFile: false, root, base: '/ai-adventure/', plugins: [artBacklog(), artBacklog(true)], server: { port: 0, host: '127.0.0.1' } });
  await server.listen();
  base = server.resolvedUrls!.local[0] + '__object_backlog/';
});
afterAll(async () => { await server?.close(); if (root) await rm(root, { recursive: true, force: true }); });
it('queues object variants separately, pins sources, guards conflicts and removes requests', async () => {
  const result = await send('PUT', { entry, expectedUpdatedAt: null });
  expect(result.status).toBe(200);
  const saved = await result.json();
  expect(JSON.parse(await readFile(join(root, 'art-backlog/objects/lit.json'), 'utf8'))).toEqual(saved);
  expect(await readFile(join(root, 'art-backlog/objects/sources', hash + '.webp'))).toEqual(image);
  expect(await (await fetch(base.replace('__object_backlog/', '__backlog/') + 'index.json')).json()).toEqual([]);
  expect((await send('PUT', { entry, expectedUpdatedAt: null })).status).toBe(409);
  const update = await send('PUT', { entry: { ...entry, instructions: 'Preserve the handle.' }, expectedUpdatedAt: saved.updatedAt });
  expect(update.status).toBe(200);
  const updated = await update.json();
  expect(await (await fetch(base + 'index.json')).json()).toEqual([updated]);
  expect((await send('DELETE', { expectedUpdatedAt: updated.updatedAt })).status).toBe(200);
});
it('rejects mismatched object identities, unknown assets and invalid source hashes', async () => {
  for (const patch of [{ object: 31 }, { kind: 'room' }, { source: '../API-TOKEN' }]) {
    expect((await send('PUT', { entry: { ...entry, ...patch }, expectedUpdatedAt: null })).status).toBe(400);
  }
  expect((await send('PUT', { entry, expectedUpdatedAt: null }, 'unknown')).status).toBe(400);
});
it('catalog covers every overlay file', async () => {
  expect(Object.keys(objectAssets).sort()).toEqual((await readdir('public/items')).filter(f => f.endsWith('.webp')).map(f => f.slice(0, -5)).sort());
});
