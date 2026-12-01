type ObjectValue = Record<string, unknown>;
type Shape = { properties: Record<string, 'string' | 'number'>; required: string[] };
export type Report = { name: string; status: 'compatible' | 'incompatible' | 'unsupported-schema'; reasons: string[] };
export const object = (value: unknown): value is ObjectValue => value !== null && typeof value === 'object' && !Array.isArray(value);
const annotations = (s: ObjectValue) => ['title', 'description'].every(k => !(k in s) || typeof s[k] === 'string');
function normalize(value: unknown): { shape?: Shape; unsupported?: string; incompatible?: string } {
  if (!object(value)) return { unsupported: 'SCHEMA_NOT_OBJECT' };
  if (Object.keys(value).some(k => !['type', 'properties', 'required', 'additionalProperties', 'title', 'description'].includes(k))) return { unsupported: 'UNKNOWN_SCHEMA_KEYWORD' };
  if (value.type !== 'object' || !object(value.properties) || !annotations(value)) return { unsupported: 'UNSUPPORTED_OBJECT_SHAPE' };
  const properties: Shape['properties'] = Object.create(null);
  for (const key of Object.keys(value.properties).sort()) {
    const prop = value.properties[key];
    if (!object(prop) || Object.keys(prop).some(k => !['type', 'title', 'description'].includes(k)) || !annotations(prop)) return { unsupported: 'UNSUPPORTED_PROPERTY_SCHEMA' };
    if (prop.type !== 'string' && prop.type !== 'number') return { unsupported: 'UNSUPPORTED_PROPERTY_TYPE' };
    properties[key] = prop.type;
  }
  const required = value.required === undefined ? [] : value.required;
  if (!Array.isArray(required) || !required.every(k => typeof k === 'string') || new Set(required).size !== required.length || required.some(k => !Object.hasOwn(properties, k))) return { unsupported: 'INVALID_REQUIRED_SET' };
  // Schema-valued additionalProperties is an unsupported nested construct.
  if ('additionalProperties' in value && typeof value.additionalProperties !== 'boolean') return { unsupported: 'UNSUPPORTED_ADDITIONAL_PROPERTIES' };
  if (value.additionalProperties !== false) return { incompatible: 'ADDITIONAL_PROPERTIES_NOT_FALSE' };
  return { shape: { properties, required: [...required].sort() } };
}
export function parseManifest(value: unknown): Map<string, Shape> {
  if (!object(value) || Object.keys(value).some(k => k !== 'tools') || !Array.isArray(value.tools)) throw Error('INVALID_MANIFEST');
  const manifest = new Map<string, Shape>();
  for (const entry of value.tools) {
    if (!object(entry) || Object.keys(entry).some(k => !['name', 'inputSchema'].includes(k)) || typeof entry.name !== 'string' || !entry.name.trim()) throw Error('INVALID_MANIFEST_ENTRY');
    if (manifest.has(entry.name)) throw Error('DUPLICATE_MANIFEST_TOOL');
    const result = normalize(entry.inputSchema);
    if (!result.shape) throw Error('INVALID_MANIFEST_SCHEMA');
    manifest.set(entry.name, result.shape);
  }
  return manifest;
}
export function inspect(tools: { name: string; inputSchema: unknown }[], manifestValue: unknown): Report[] {
  const manifest = parseManifest(manifestValue);
  const reports: Report[] = tools.map(tool => {
    const expected = manifest.get(tool.name);
    if (!expected) return { name: tool.name, status: 'incompatible', reasons: ['UNKNOWN_TOOL'] };
    const actual = normalize(tool.inputSchema);
    if (actual.unsupported) return { name: tool.name, status: 'unsupported-schema', reasons: [actual.unsupported] };
    if (actual.incompatible) return { name: tool.name, status: 'incompatible', reasons: [actual.incompatible] };
    const shape = actual.shape!;
    const reasons: string[] = [];
    if (JSON.stringify(Object.keys(shape.properties)) !== JSON.stringify(Object.keys(expected.properties))) reasons.push('PROPERTY_SET_MISMATCH');
    if (Object.keys(expected.properties).some(k => Object.hasOwn(shape.properties, k) && expected.properties[k] !== shape.properties[k])) reasons.push('PROPERTY_TYPE_MISMATCH');
    if (JSON.stringify(shape.required) !== JSON.stringify(expected.required)) reasons.push('REQUIRED_SET_MISMATCH');
    return { name: tool.name, status: reasons.length ? 'incompatible' : 'compatible', reasons };
  });
  for (const name of manifest.keys()) if (!tools.some(t => t.name === name)) reports.push({ name, status: 'incompatible', reasons: ['MISSING_TOOL'] });
  return reports.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
}


