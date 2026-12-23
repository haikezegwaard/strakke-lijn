import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
const out = await build({ entryPoints: ['src/bench/main.ts'], bundle: true, write: false, format: 'iife', target: 'es2022', charset: 'utf8' });
const html = await readFile('src/bench/index.html', 'utf8');
await mkdir('dist', { recursive: true });
await writeFile('dist/index.html', html.replace('/*BUNDLE*/', () => out.outputFiles[0].text));
