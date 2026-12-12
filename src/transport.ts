import { spawn } from 'node:child_process';
import net from 'node:net';
import { Duplex } from 'node:stream';

/**
 * How bytes reach the TV.
 * - direct: Node's own sockets.
 * - nc: through Apple's /usr/bin/nc. On macOS, Local Network privacy can block Node from the LAN
 *   while Apple's own binaries still get through (see docs/decisions.md).
 */
export type Transport = 'direct' | 'nc';

const NC = '/usr/bin/nc';

export function openSocket(host: string, port: number, transport: Transport): Duplex {
  if (transport === 'direct') return net.connect(port, host);

  const child = spawn(NC, ['-G', '3', host, String(port)], { stdio: ['pipe', 'pipe', 'ignore'] });
  // Duplex.from accepts a { readable, writable } pair at runtime; @types/node doesn't model it.
  const socket = Duplex.from({ readable: child.stdout, writable: child.stdin } as unknown as Duplex);
  child.on('exit', (code) => {
    if (code !== 0) socket.destroy(new Error(`cannot reach ${host}:${port}`));
  });
  socket.on('close', () => child.kill());
  return socket;
}

export function isReachable(host: string, port: number, transport: Transport, timeoutMs = 1500): Promise<boolean> {
  if (transport === 'nc') {
    const seconds = String(Math.max(1, Math.round(timeoutMs / 1000)));
    return new Promise((resolve) => {
      spawn(NC, ['-z', '-G', seconds, host, String(port)], { stdio: 'ignore' })
        .on('exit', (code) => resolve(code === 0))
        .on('error', () => resolve(false));
    });
  }
  return new Promise((resolve) => {
    const socket = net.connect(port, host);
    const done = (result: boolean) => {
      socket.destroy();
      resolve(result);
    };
    socket.setTimeout(timeoutMs, () => done(false));
    socket.on('connect', () => done(true));
    socket.on('error', () => done(false));
  });
}

/** Picks direct when Node can reach the TV, else falls back to nc. */
export async function detectTransport(host: string, port: number): Promise<Transport> {
  return (await isReachable(host, port, 'direct', 2000)) ? 'direct' : 'nc';
}
