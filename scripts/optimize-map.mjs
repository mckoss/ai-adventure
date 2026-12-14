import { build } from 'vite';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
await build({configFile:false,logLevel:'error',build:{ssr:process.argv.includes('--route-only')?'scripts/map-rerouter.ts':'scripts/map-optimizer.ts',outDir:'node_modules/.cache/cave-map',emptyOutDir:true,rollupOptions:{output:{entryFileNames:'optimizer.mjs'}}}});
await import(pathToFileURL(resolve('node_modules/.cache/cave-map/optimizer.mjs')).href);
