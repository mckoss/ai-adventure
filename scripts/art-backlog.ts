import { readFile, readdir, mkdir, rename, unlink, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import type { Plugin } from 'vite';
import { objectAssets } from '../src/object-assets.ts';

export type RequestItem = {
  kind?: 'object'; object?: number;
  scene: string; room: number; state: number;
  action: 'revert' | 'regenerate'; source: string; instructions: string;
  updatedAt: string;
};
export function validateRequest(value: unknown, scene: string, objects = false): RequestItem {
  const v = value as RequestItem;
  if (!v || !(objects ? Object.hasOwn(objectAssets, scene) && v.kind === 'object' && objectAssets[scene].id === v.object : /^\d+(?:-[a-z]+)?$/.test(scene)) || v.scene !== scene ||
      !Number.isInteger(v.room) || v.room < 1 || v.room > 140 || (!objects && Number(scene.split('-')[0]) !== v.room) ||
      !Number.isInteger(v.state) || v.state < 0 || v.state > 2 ||
      !['revert', 'regenerate'].includes(v.action) ||
      !/^[a-f0-9]{40}$/.test(v.source) || typeof v.instructions !== 'string' || v.instructions.length > 12000)
    throw new Error('Invalid rework request');
  return { ...(objects ? { kind: 'object' as const, object: v.object } : {}), scene, room: v.room, state: v.state, action: v.action, source: v.source,
    instructions: v.instructions.trim(), updatedAt: new Date().toISOString() };
}

export function artBacklog(objects = false): Plugin {
  return {
    name: objects ? 'object-art-backlog' : 'art-backlog', apply: 'serve',
    configureServer(server) {
      const directory = resolve(server.config.root, objects ? 'art-backlog/objects' : 'art-backlog');
      const prefix = server.config.base + (objects ? '__object_backlog/' : '__backlog/');
      // Serialize read/modify/write operations, including requests from different tabs.
      let pending = Promise.resolve();
      server.middlewares.use((req, res, next) => {
        if (!req.url?.startsWith(prefix)) return next();
        const handle = async () => {
          res.setHeader('Cache-Control', 'no-store');
          res.setHeader('Content-Type', 'application/json');
          const reply = (status: number, data: unknown) => { res.statusCode = status; res.end(JSON.stringify(data)); };
          try {
            const scene = req.url!.slice(prefix.length);
            await mkdir(directory, { recursive: true });
            if (req.method === 'GET' && scene === 'index.json') {
              const entries = await Promise.all((await readdir(directory)).filter(f => (objects ? /^(?:\d+|[a-z]+)\.json$/ : /^\d+(?:-[a-z]+)?\.json$/).test(f))
                .map(async f => JSON.parse(await readFile(resolve(directory, f), 'utf8'))));
              return reply(200, entries);
            }
            if (!(objects ? Object.hasOwn(objectAssets, scene) : /^\d+(?:-[a-z]+)?$/.test(scene))) return reply(400, { error: 'Invalid scene' });
            if (req.method !== 'PUT' && req.method !== 'DELETE') return reply(405, { error: 'Method not allowed' });
            if (req.headers.origin && req.headers.origin !== `http://${req.headers.host}`) return reply(403, { error: 'Origin not allowed' });
            if (req.headers['content-type'] !== 'application/json') return reply(415, { error: 'JSON required' });
            let body = '';
            for await (const chunk of req) {
              body += chunk;
              if (Buffer.byteLength(body) > 20000) return reply(413, { error: 'Request too large' });
            }
            const input = JSON.parse(body);
            const file = resolve(directory, scene + '.json');
            const existing = await readFile(file, 'utf8').catch((e: NodeJS.ErrnoException) => { if (e.code === 'ENOENT') return ''; throw e; });
            if ((existing ? JSON.parse(existing).updatedAt : null) !== input.expectedUpdatedAt)
              return reply(409, { error: 'This request changed in another tab. Reload before editing.' });
            if (req.method === 'DELETE') {
              if (existing) await unlink(file);
              return reply(200, { removed: scene });
            }
            const entry = validateRequest(input.entry, scene, objects);
            // Pin the actual image bytes, including uncommitted current artwork.
            const current = await readFile(resolve(server.config.root, objects ? 'public/items' : 'public/rooms', scene + '.webp'));
            const hash = createHash('sha1').update(`blob ${current.length}\0`).update(current).digest('hex');
            if (entry.source === hash) {
              await mkdir(resolve(directory, 'sources'), { recursive: true });
              await writeFile(resolve(directory, 'sources', hash + '.webp'), current);
            } else {
              const { execFile } = await import('node:child_process');
              const { promisify } = await import('node:util');
              const run = promisify(execFile);
              const history = await run('git', ['log', '--format=', '--raw', '--no-abbrev', '--', (objects ? 'public/items/' : 'public/rooms/') + scene + '.webp'], { cwd: server.config.root });
              if (!history.stdout.split('\n').some(line => line.split(' ')[3] === entry.source)) return reply(400, { error: 'Source is not a render for this scene' });
              const { stdout } = await run('git', ['cat-file', 'blob', entry.source], { cwd: server.config.root, encoding: 'buffer', maxBuffer: 8 * 1024 * 1024 });
              await mkdir(resolve(directory, 'sources'), { recursive: true });
              await writeFile(resolve(directory, 'sources', entry.source + '.webp'), stdout);
            }
            await writeFile(file + '.tmp', JSON.stringify(entry, null, 2) + '\n');
            await rename(file + '.tmp', file);
            reply(200, entry);
          } catch (error) { reply(400, { error: error instanceof Error ? error.message : 'Could not save backlog' }); }
        };
        pending = pending.then(handle, handle);
      });
    },
  };
}
