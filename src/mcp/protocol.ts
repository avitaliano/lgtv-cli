import type { Tool } from './tools.ts';

// Minimal MCP server: JSON-RPC 2.0 with initialize, ping, tools/list and tools/call.
// Both transports (stdio, HTTP) feed messages through handle().

const PROTOCOL_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];

interface Request {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

export interface Response {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: unknown;
  error?: { code: number; message: string };
}

export interface Server {
  /** Returns the response, or undefined for notifications and client responses. */
  handle(message: unknown): Promise<Response | undefined>;
}

/** Runs one call at a time: each tool opens its own TV connection, and the TV shouldn't see two at once. */
function serial() {
  let tail: Promise<unknown> = Promise.resolve();
  return <T>(fn: () => Promise<T>): Promise<T> => {
    const result = tail.then(fn, fn);
    tail = result.catch(() => undefined);
    return result;
  };
}

export function createServer(tools: Tool[], version: string): Server {
  const queue = serial();

  async function callTool(params: Record<string, unknown> = {}) {
    const tool = tools.find((candidate) => candidate.name === params.name);
    if (!tool) throw Object.assign(new Error(`unknown tool "${params.name}"`), { code: -32602 });
    const args = (params.arguments ?? {}) as Record<string, unknown>;
    try {
      const output = await queue(() => tool.run(args));
      return { content: [{ type: 'text', text: output }] };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return { content: [{ type: 'text', text: message }], isError: true };
    }
  }

  async function dispatch(method: string, params?: Record<string, unknown>): Promise<unknown> {
    switch (method) {
      case 'initialize': {
        const requested = String(params?.protocolVersion ?? '');
        return {
          protocolVersion: PROTOCOL_VERSIONS.includes(requested) ? requested : PROTOCOL_VERSIONS[0],
          capabilities: { tools: {} },
          serverInfo: { name: 'lgtv', version },
        };
      }
      case 'ping': return {};
      case 'tools/list':
        return { tools: tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) };
      case 'tools/call': return callTool(params);
      default: throw Object.assign(new Error(`method not found: ${method}`), { code: -32601 });
    }
  }

  return {
    async handle(message) {
      const request = message as Request;
      if (typeof request !== 'object' || request === null || typeof request.method !== 'string') {
        // A response from the client, or junk: answer junk only if it carries an id.
        if (request && typeof request === 'object' && 'id' in request && !('result' in request || 'error' in request)) {
          return { jsonrpc: '2.0', id: request.id ?? null, error: { code: -32600, message: 'invalid request' } };
        }
        return undefined;
      }
      if (request.id === undefined) return undefined; // notification (e.g. notifications/initialized)
      try {
        return { jsonrpc: '2.0', id: request.id, result: await dispatch(request.method, request.params) };
      } catch (error) {
        const code = (error as { code?: number }).code ?? -32603;
        return { jsonrpc: '2.0', id: request.id, error: { code, message: (error as Error).message } };
      }
    },
  };
}
