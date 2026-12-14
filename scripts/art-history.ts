import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { Plugin } from 'vite';

const git = promisify(execFile);

async function history(root: string, objects: boolean) {
  const directory = objects ? 'public/items' : 'public/rooms';
  const assetPath = new RegExp('^' + directory + '/([a-z0-9-]+)\\.webp$');
  const run = async (...args: string[]) =>
    (await git('git', args, { cwd: root, maxBuffer: 16 * 1024 * 1024 })).stdout;
  const raw = await run('log', '--format=%H', '--no-abbrev', '--no-renames',
    '--raw', '--diff-filter=AM', '--', directory);
  const modified = new Set((await run('diff', 'HEAD', '--name-only', '--', directory)).split('\n'));
  const index: Record<string, { hash: string; version: string }[]> = {};
  const blobs = new Set<string>();
  let version = '';
  for (const line of raw.split('\n')) {
    if (/^[a-f0-9]{40,64}$/.test(line)) {
      version = JSON.parse(await run('show', line + ':package.json')).version;
      continue;
    }
    const [meta, file] = line.split('\t');
    const key = assetPath.exec(file)?.[1];
    if (!key) continue;
    const hash = meta.split(' ')[3];
    if (!/^[a-f0-9]{40,64}$/.test(hash)) continue;
    const list = index[key] ??= [];
    if (list.some(entry => entry.hash === hash)) continue;
    list.push({ hash, version });
    blobs.add(hash);
  }
  // The live preview already displays the currently checked-out render.
  for (const [key, list] of Object.entries(index)) {
    if (!modified.has(directory + '/' + key + '.webp')) list.shift();
  }
  return { index, blobs };
}

/** Only the local Vite server exposes the historical WebPs. */
export function artHistory(objects = false): Plugin {
  return {
    name: objects ? 'object-art-history' : 'room-art-history',
    apply: 'serve',
    configureServer(server) {
      const prefix = server.config.base + (objects ? '__object_art/' : '__art/');
      let archive: Awaited<ReturnType<typeof history>> | undefined;
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith(prefix)) return next();
        const key = req.url.slice(prefix.length);
        try {
          if (key === 'index.json') {
            archive = await history(server.config.root, objects);
            res.setHeader('Cache-Control', 'no-store');
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(archive.index));
          } else if (archive?.blobs.has(key)) {
            // Only serve objects discovered in the selected artwork directory, never arbitrary revisions.
            const { stdout } = await git('git', ['cat-file', 'blob', key],
              { cwd: server.config.root, encoding: 'buffer', maxBuffer: 8 * 1024 * 1024 });
            res.setHeader('Content-Type', 'image/webp');
            res.setHeader('Cache-Control', 'private, max-age=86400, immutable');
            res.end(stdout);
          } else {
            res.statusCode = 404;
            res.end();
          }
        } catch {
          res.statusCode = 503;
          res.end('Room history unavailable');
        }
      });
    },
  };
}
