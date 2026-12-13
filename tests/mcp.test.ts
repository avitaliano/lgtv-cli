import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { createHttpServer, parseListen } from '../src/mcp/http.ts';
import { createServer } from '../src/mcp/protocol.ts';
import type { Tool } from '../src/mcp/tools.ts';
import { TOOLS } from '../src/mcp/tools.ts';

const calls: string[] = [];
const fakeTools: Tool[] = [
  { name: 'echo', description: 'echo', inputSchema: { type: 'object' }, run: async (args) => `said ${args.text}` },
  { name: 'boom', description: 'fails', inputSchema: { type: 'object' }, run: async () => { throw new Error('TV unreachable'); } },
  {
    name: 'slow',
    description: 'records order',
    inputSchema: { type: 'object' },
    run: async (args) => {
      calls.push(`start ${args.n}`);
      await new Promise((resolve) => setTimeout(resolve, 20));
      calls.push(`end ${args.n}`);
      return String(args.n);
    },
  },
];

const server = createServer(fakeTools, '9.9.9');
const call = (name: string, args: Record<string, unknown> = {}, id = 1) =>
  server.handle({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } });

describe('MCP protocol', () => {
  it('initializes, echoing a supported protocol version', async () => {
    const response = await server.handle({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26' } });
    expect(response?.result).toEqual({
      protocolVersion: '2025-03-26',
      capabilities: { tools: {} },
      serverInfo: { name: 'lgtv', version: '9.9.9' },
    });
  });

  it('offers its own version for an unknown one', async () => {
    const response = await server.handle({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '1999-01-01' } });
    expect((response?.result as { protocolVersion: string }).protocolVersion).toBe('2025-06-18');
  });

  it('ignores notifications', async () => {
    expect(await server.handle({ jsonrpc: '2.0', method: 'notifications/initialized' })).toBeUndefined();
  });

  it('lists tools without their run functions', async () => {
    const response = await server.handle({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    const tools = (response?.result as { tools: Record<string, unknown>[] }).tools;
    expect(tools.map((tool) => tool.name)).toEqual(['echo', 'boom', 'slow']);
    expect(tools[0]).toEqual({ name: 'echo', description: 'echo', inputSchema: { type: 'object' } });
  });

  it('calls a tool and returns text', async () => {
    const response = await call('echo', { text: 'hi' });
    expect(response?.result).toEqual({ content: [{ type: 'text', text: 'said hi' }] });
  });

  it('reports a failing tool as an error result, not a protocol error', async () => {
    const response = await call('boom');
    expect(response?.result).toEqual({ content: [{ type: 'text', text: 'TV unreachable' }], isError: true });
  });

  it('rejects unknown tools and methods', async () => {
    expect((await call('nope'))?.error?.code).toBe(-32602);
    expect((await server.handle({ jsonrpc: '2.0', id: 3, method: 'resources/list' }))?.error?.code).toBe(-32601);
  });

  it('runs tool calls one at a time', async () => {
    calls.length = 0;
    await Promise.all([call('slow', { n: 1 }, 1), call('slow', { n: 2 }, 2)]);
    expect(calls).toEqual(['start 1', 'end 1', 'start 2', 'end 2']);
  });
});

describe('lgtv tools', () => {
  it('exposes the TV tools with object schemas and no setup', () => {
    expect(TOOLS.map((tool) => tool.name)).toEqual([
      'tv_status', 'tv_power', 'tv_volume', 'tv_inputs', 'tv_apps', 'tv_launch_app', 'tv_press_keys', 'tv_toast',
    ]);
    for (const tool of TOOLS) expect(tool.inputSchema.type).toBe('object');
  });

  it('validates arguments before touching the TV', async () => {
    const byName = (name: string) => TOOLS.find((tool) => tool.name === name)!;
    await expect(byName('tv_power').run({ state: 'maybe' })).rejects.toThrow('"state" must be');
    await expect(byName('tv_launch_app').run({})).rejects.toThrow('"name" is required');
    await expect(byName('tv_press_keys').run({ keys: [] })).rejects.toThrow('"keys" must be');
  });
});

describe('MCP over HTTP', () => {
  let close: (() => void) | undefined;
  afterEach(() => close?.());

  async function start() {
    const httpServer = createHttpServer(server, 'secret');
    await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
    close = () => httpServer.close();
    const { port } = httpServer.address() as AddressInfo;
    return (body: unknown, token = 'secret', method = 'POST', path = '/mcp') =>
      fetch(`http://127.0.0.1:${port}${path}`, {
        method,
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: method !== 'POST' ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
      });
  }

  it('needs the bearer token', async () => {
    const post = await start();
    expect((await post({ jsonrpc: '2.0', id: 1, method: 'ping' }, 'wrong')).status).toBe(401);
  });

  it('answers requests with JSON and notifications with 202', async () => {
    const post = await start();
    const response = await post({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
    expect(response.status).toBe(200);
    expect((await response.json()).result.tools).toHaveLength(3);
    expect((await post({ jsonrpc: '2.0', method: 'notifications/initialized' })).status).toBe(202);
  });

  it('rejects GET, other paths and bad JSON', async () => {
    const post = await start();
    expect((await post(undefined, 'secret', 'GET')).status).toBe(405);
    expect((await post({}, 'secret', 'POST', '/other')).status).toBe(404);
    expect((await post('not json{')).status).toBe(400);
  });
});

describe('parseListen', () => {
  it('defaults to loopback', () => {
    expect(parseListen(undefined)).toEqual({ host: '127.0.0.1', port: 8765 });
    expect(parseListen('9000')).toEqual({ host: '127.0.0.1', port: 9000 });
    expect(parseListen('0.0.0.0:9000')).toEqual({ host: '0.0.0.0', port: 9000 });
    expect(() => parseListen('host:abc')).toThrow('invalid listen address');
  });
});
