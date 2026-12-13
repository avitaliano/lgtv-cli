import readline from 'node:readline';
import type { Server } from './protocol.ts';

/** MCP over stdio: one JSON-RPC message per line. stdout carries only protocol messages. */
export function serveStdio(server: Server): Promise<void> {
  const lines = readline.createInterface({ input: process.stdin });
  const pending = new Set<Promise<void>>();

  lines.on('line', (line) => {
    if (!line.trim()) return;
    const work = respond(server, line).finally(() => pending.delete(work));
    pending.add(work);
  });

  return new Promise((resolve) => {
    lines.on('close', async () => {
      await Promise.all(pending);
      resolve();
    });
  });
}

async function respond(server: Server, line: string): Promise<void> {
  let message: unknown;
  try {
    message = JSON.parse(line);
  } catch {
    write({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'parse error' } });
    return;
  }
  const response = await server.handle(message);
  if (response) write(response);
}

function write(message: unknown): void {
  process.stdout.write(JSON.stringify(message) + '\n');
}
