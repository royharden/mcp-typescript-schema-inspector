import { spawnSync } from 'node:child_process';
const env = { DO_NOT_TRACK: '1', OTEL_SDK_DISABLED: 'true', NO_COLOR: '1', TSX_DISABLE_CACHE: '1' };
for (const key of ['SystemRoot', 'WINDIR', 'PATH', 'TEMP', 'TMP']) if (process.env[key]) env[key] = process.env[key];
for (const args of [ ['node_modules/typescript/bin/tsc', '--noEmit'], ['--import', './scripts/offline.mjs', '--import', 'tsx', '--test', 'tests/inspector.test.ts'] ]) {
  const result = spawnSync(process.execPath, args, { env, stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

