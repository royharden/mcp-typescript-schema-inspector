import { readFileSync } from 'node:fs';
import { discover, fixtures, localFixture } from './fixtures.ts';
import { inspect, parseManifest } from './inspector.ts';
try {
  const [fixtureName, manifestPath, ...extra] = process.argv.slice(2);
  if (!Object.hasOwn(fixtures, fixtureName ?? '') || !manifestPath || extra.length) throw Error('INVALID_ARGUMENTS');
  const manifest: unknown = JSON.parse(readFileSync(manifestPath, 'utf8'));
  parseManifest(manifest);
  const report = inspect(await discover(localFixture(fixtures[fixtureName])), manifest);
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = report.every(t => t.status === 'compatible') ? 0 : 1;
} catch {
  // Controlled diagnostics deliberately omit file contents, paths and environment.
  console.error(JSON.stringify({ error: 'INVALID_INPUT_OR_DISCOVERY_FAILURE' }));
  process.exitCode = 2;
}
