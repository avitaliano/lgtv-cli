import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { configPath } from '../config.ts';
import type { Server } from './protocol.ts';

// MCP streamable HTTP, stateless: POST /mcp with one JSON-RPC message, JSON back. No SSE, no sessions.

const MAX_BODY = 1024 * 1024;

export function tokenPath(): string {
  return path.join(path.dirname(configPath()), 'mcp-token');
}

/** Reads the bearer token, creating it (mode 600) on first use. */
export function loadOrCreateToken(): string {
  const file = tokenPath();
  if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8').trim();
  const token = crypto.randomBytes(32).toString('hex');
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  fs.writeFileSync(file, token + '\n', { mode: 0o600 });
  return token;
}

function authorised(header: string | undefined, token: string): boolean {
  const expected = Buffer.from(`Bearer ${token}`);
  const given = Buffer.from(header ?? '');
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

function send(res: http.ServerResponse, status: number, body?: unknown): void {
  if (body === undefined) {
    res.writeHead(status).end();
    return;
  }
  res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
}

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (chunk: string) => {
      body += chunk;
      if (body.length > MAX_BODY) reject(new Error('body too large'));
    });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

export function createHttpServer(server: Server, token: string): http.Server {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (url.pathname !== '/mcp') return send(res, 404);
    if (!authorised(req.headers.authorization, token)) return send(res, 401, { error: 'unauthorised' });
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return send(res, 405);
    }
    let message: unknown;
    try {
      message = JSON.parse(await readBody(req));
    } catch {
      return send(res, 400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'parse error' } });
    }
    const response = await server.handle(message);
    return response ? send(res, 200, response) : send(res, 202);
  });
}

/** Parses "host:port", "port" or nothing into a listen address; loopback by default. */
export function parseListen(value: string | undefined): { host: string; port: number } {
  const fallback = { host: '127.0.0.1', port: 8765 };
  if (!value) return fallback;
  const index = value.lastIndexOf(':');
  const host = index === -1 ? fallback.host : value.slice(0, index);
  const port = Number(index === -1 ? value : value.slice(index + 1));
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error(`invalid listen address "${value}"`);
  return { host, port };
}
