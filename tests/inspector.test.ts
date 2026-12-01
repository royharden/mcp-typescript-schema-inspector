import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { inspect, parseManifest } from '../src/inspector.ts';
import { discover, endpoint, fixtures, localFixture, schema } from '../src/fixtures.ts';
const manifest = JSON.parse(readFileSync('manifest.json', 'utf8'));
const one = { tools: [fixtures.matching[0]] };
const check = (s: unknown) => inspect([{ name: 'echo', inputSchema: s }], one)[0];
test('real modern discovery, sorted deterministic JSON, zero calls', async () => {
  const fixture = localFixture([...fixtures.matching].reverse());
  const tools = await discover(fixture);
  assert.deepEqual(inspect(tools, manifest), [
    { name: 'calculate', status: 'compatible', reasons: [] },
    { name: 'echo', status: 'compatible', reasons: [] },
  ]);
  assert.equal(fixture.state.invocations, 0);
  assert.ok(fixture.state.methods.includes('server/discover'));
  assert.ok(fixture.state.methods.includes('tools/list'));
  assert.ok(fixture.state.methods.every(m => ['server/discover', 'tools/list'].includes(m)));
  assert.ok(fixture.state.eras.length > 0 && fixture.state.eras.every(e => e === 'modern'));
  assert.equal(JSON.stringify(inspect(tools, manifest)), JSON.stringify(inspect([...tools].reverse(), manifest)));
});
test('second synthetic fixture is incompatible through actual discovery', async () => {
  const fixture = localFixture(fixtures.incompatible);
  const reports = inspect(await discover(fixture), manifest);
  assert.equal(reports.find(t => t.name === 'echo')?.status, 'incompatible');
  assert.deepEqual(reports.find(t => t.name === 'surprise')?.reasons, ['UNKNOWN_TOOL']);
  assert.deepEqual(reports.find(t => t.name === 'calculate')?.reasons, ['MISSING_TOOL']);
  assert.equal(fixture.state.invocations, 0);
});
for (const [name, value, reason] of [
  ['wrong primitive', schema({ text: { type: 'number' } }), 'PROPERTY_TYPE_MISMATCH'],
  ['missing property', schema({}), 'PROPERTY_SET_MISMATCH'],
  ['extra property', schema({ text: { type: 'string' }, extra: { type: 'string' } }), 'PROPERTY_SET_MISMATCH'],
  ['required absent', { type: 'object', properties: { text: { type: 'string' } }, additionalProperties: false }, 'REQUIRED_SET_MISMATCH'],
  ['smaller required set', schema(undefined, []), 'REQUIRED_SET_MISMATCH'],
  ['additional true', { ...schema(), additionalProperties: true }, 'ADDITIONAL_PROPERTIES_NOT_FALSE'],
  ['additional absent', { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] }, 'ADDITIONAL_PROPERTIES_NOT_FALSE'],
] as const) test(name, () => {
  const report = check(value);
  assert.equal(report.status, 'incompatible');
  assert.ok(report.reasons.includes(reason));
});
for (const [name, value] of Object.entries({
  unknown: { ...schema(), futureKeyword: true },
  reference: { ...schema(), $ref: '#/$defs/x' },
  nested: schema({ text: { type: 'object', properties: {} } }),
  union: schema({ text: { type: ['string', 'number'] } }),
  constraint: schema({ text: { type: 'string', minLength: 1 } }),
  array: schema({ text: { type: 'array', items: { type: 'string' } } }),
  boolean: schema({ text: { type: 'boolean' } }),
  unknownProperty: schema({ text: { type: 'string', surprise: false } }),
  nestedAdditional: { ...schema(), additionalProperties: { type: 'string' } },
  duplicateRequired: { ...schema(), required: ['text', 'text'] },
})) test(`fail closed: ${name}`, () => assert.equal(check(value).status, 'unsupported-schema'));
test('required differences in both directions and order normalization', () => {
  const full = schema({ z: { type: 'string' }, a: { type: 'number' } }, ['z', 'a']);
  const expected = { tools: [{ name: 'echo', inputSchema: full }] };
  const reversed = { ...full, properties: { a: { type: 'number', title: 'ignored' }, z: { type: 'string' } }, required: ['a', 'z'], description: 'ignored' };
  assert.equal(inspect([{ name: 'echo', inputSchema: reversed }], expected)[0].status, 'compatible');
  const optional = { ...full, required: ['a'] };
  assert.equal(inspect([{ name: 'echo', inputSchema: optional }], expected)[0].status, 'incompatible');
  assert.equal(inspect([{ name: 'echo', inputSchema: full }], { tools: [{ name: 'echo', inputSchema: optional }] })[0].status, 'incompatible');
});
test('invalid and duplicate manifests are controlled errors', () => {
  for (const value of [null, {}, { tools: [one.tools[0], one.tools[0]] }, { tools: [{ name: '', inputSchema: schema() }] }, { tools: [{ name: 'echo', inputSchema: { ...schema(), additionalProperties: true } }] }, { tools: [{ name: 'echo', inputSchema: { ...schema(), anyOf: [] } }] }]) assert.throws(() => parseManifest(value));
});
test('injected fetch rejects unintended destinations and invocation requests', async () => {
  const f = localFixture(fixtures.matching);
  try {
    await assert.rejects(f.fetch('https://outside.invalid'), /UNEXPECTED_DESTINATION/);
    await assert.rejects(f.fetch(endpoint, { method: 'POST', body: JSON.stringify({ method: 'tools/call' }) }), /UNEXPECTED_METHOD/);
    assert.equal(f.state.invocations, 0);
    await assert.rejects(async () => globalThis.fetch('https://outside.invalid'), /OFFLINE_BOUNDARY/);
  } finally { await f.close(); }
});
function cli(args: string[]) {
  return spawnSync(process.execPath, ['--import', './scripts/offline.mjs', '--import', 'tsx', 'src/cli.ts', ...args], { encoding: 'utf8', env: process.env });
}
test('CLI success, incompatibility and invalid/duplicate manifest exits without data disclosure', () => {
  const success = cli(['matching', 'manifest.json']);
  assert.equal(success.status, 0, success.stderr);
  assert.equal(JSON.parse(success.stdout)[0].name, 'calculate');
  assert.equal(cli(['incompatible', 'manifest.json']).status, 1);
  const dir = mkdtempSync(join('node_modules', '.schema-inspector-'));
  try {
    for (const content of ['private-synthetic-invalid-json', JSON.stringify({ tools: [one.tools[0], one.tools[0]] })]) {
      const path = join(dir, 'invalid.json'); writeFileSync(path, content);
      const bad = cli(['matching', path]);
      assert.equal(bad.status, 2);
      assert.equal(bad.stdout, '');
      assert.equal(bad.stderr.trim(), '{"error":"INVALID_INPUT_OR_DISCOVERY_FAILURE"}');
    }
  } finally { rmSync(dir, { recursive: true }); }
});


