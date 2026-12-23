import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
const out = await build({ entryPoints: ['src/view/main.ts'], bundle: true, write: false, format: 'iife', target: 'es2022', charset: 'utf8' });
const html = await readFile('src/view/index.html', 'utf8');
await mkdir('docs', { recursive: true });
await writeFile('docs/index.html', html.replace('/*BUNDLE*/', () => out.outputFiles[0].text));
