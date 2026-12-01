import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { createMcpHandler, McpServer } from '@modelcontextprotocol/server';

export const endpoint = 'https://fixture.invalid/mcp';
export type Tool = { name: string; inputSchema: { type: 'object'; [key: string]: unknown } };
export const schema = (properties: Record<string, unknown> = { text: { type: 'string' } }, required = Object.keys(properties)) =>
  ({ type: 'object' as const, properties, required, additionalProperties: false });
export const fixtures: Record<string, Tool[]> = {
  matching: [{ name: 'echo', inputSchema: schema() }, { name: 'calculate', inputSchema: schema({ amount: { type: 'number' } }) }],
  incompatible: [{ name: 'echo', inputSchema: schema({ text: { type: 'number' } }) }, { name: 'surprise', inputSchema: schema() }],
};
export function localFixture(tools: Tool[]) {
  const state = { invocations: 0, methods: [] as string[], eras: [] as string[] };
  const handler = createMcpHandler(ctx => {
    state.eras.push(ctx.era);
    const server = new McpServer({ name: 'synthetic-inspector-fixture', version: '1' }, { capabilities: { tools: {} } });
    server.server.setRequestHandler('tools/list', async () => ({ tools }));
    server.server.setRequestHandler('tools/call', async () => {
      state.invocations++;
      throw Error('Tool invocation forbidden');
    });
    return server;
  }, { legacy: 'reject' });
  const fetch: typeof globalThis.fetch = async (input, init) => {
    const request = new Request(input, init);
    if (request.url !== endpoint || request.method !== 'POST') throw Error('UNEXPECTED_DESTINATION');
    const body = await request.clone().json() as { method: string };
    state.methods.push(body.method);
    if (!['server/discover', 'tools/list'].includes(body.method)) throw Error('UNEXPECTED_METHOD');
    return handler.fetch(request);
  };
  return { state, fetch, close: () => handler.close() };
}
export async function discover(fixture: ReturnType<typeof localFixture>) {
  const client = new Client({ name: 'schema-inspector', version: '0.1' }, { versionNegotiation: { mode: { pin: '2026-07-28' } } });
  try {
    await client.connect(new StreamableHTTPClientTransport(new URL(endpoint), { fetch: fixture.fetch }));
    if (client.getProtocolEra() !== 'modern') throw Error('WRONG_PROTOCOL_ERA');
    return (await client.listTools()).tools;
  } finally {
    await client.close();
    await fixture.close();
  }
}


