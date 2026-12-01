import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
const sha = '39ae8e6192cf43273aaaf2de4169dfa9f7216e28';
if (process.argv.length !== 3) throw Error('Pass the path to the pinned SDK checkout');
const upstream = resolve(process.argv[2]);
const git = (...args) => execFileSync('git', ['-C', upstream, ...args], { encoding: 'utf8' }).trim();
if (git('rev-parse', 'HEAD') !== sha || git('remote', 'get-url', 'origin') !== 'https://github.com/modelcontextprotocol/typescript-sdk.git') throw Error('SDK identity mismatch');
// Read Git blobs, never copy uncommitted working-tree files. Dependencies stay disposable.
for (const name of ['core', 'core-internal', 'client', 'server']) {
  const base = `packages/${name}`;
  const dest = resolve('node_modules/@modelcontextprotocol', name);
  if (existsSync(dest)) throw Error('SDK already provisioned; use a fresh npm ci before setup');
  for (const file of git('ls-tree', '-r', '--name-only', sha, `${base}/src`).split('\n')) {
    const out = resolve(dest, file.slice(base.length + 1));
    mkdirSync(resolve(out, '..'), { recursive: true });
    writeFileSync(out, execFileSync('git', ['-C', upstream, 'show', `${sha}:${file}`]));
  }
  const pkg = JSON.parse(git('show', `${sha}:${base}/package.json`));
  const exports = { '.': './src/index.ts' };
  if (name === 'core') Object.assign(exports, { './internal': './src/internal.ts', './ext/skills': './src/ext/skills/index.ts' });
  if (name === 'core-internal') Object.assign(exports, { './public': './src/exports/public/index.ts', './types': './src/exports/types/index.ts', './validators/ajv': './src/validators/ajvProvider.ts', './validators/cfWorker': './src/validators/cfWorkerProvider.ts', './ext/skills': './src/ext/skills/index.ts' });
  if (name === 'server' || name === 'client') exports['./_shims'] = './src/shimsNode.ts';
  writeFileSync(resolve(dest, 'package.json'), JSON.stringify({ name: pkg.name, version: pkg.version, license: pkg.license, type: 'module', exports }, null, 2));
  writeFileSync(resolve(dest, 'LICENSE'), execFileSync('git', ['-C', upstream, 'show', `${sha}:LICENSE`]));
}
writeFileSync('node_modules/sdk-source.json', JSON.stringify({ sha, upstream }, null, 2));
console.log(`Provisioned exact SDK Git blobs: ${sha}`);

