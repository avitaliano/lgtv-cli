import { afterEach, describe, expect, it } from 'vitest';
import { WebSocketServer } from 'ws';
import type { WebSocket } from 'ws';
import { SsapClient } from '../src/ssap.ts';

type Handler = (message: any, reply: (response: object) => void) => void;

let server: WebSocketServer | undefined;
let client: SsapClient | undefined;

async function fakeTv(handler: Handler): Promise<SsapClient> {
  server = new WebSocketServer({ port: 0 });
  server.on('connection', (socket: WebSocket) => {
    socket.on('message', (data) => {
      handler(JSON.parse(String(data)), (response) => socket.send(JSON.stringify(response)));
    });
  });
  await new Promise((resolve) => server!.once('listening', resolve));
  const { port } = server.address() as { port: number };
  client = await SsapClient.connect(`ws://127.0.0.1:${port}/`);
  return client;
}

afterEach(async () => {
  client?.close();
  await new Promise((resolve) => (server ? server.close(resolve) : resolve(undefined)));
  client = server = undefined;
});

describe('register', () => {
  it('shows the prompt, then returns the new client key', async () => {
    const tv = await fakeTv((message, reply) => {
      expect(message.type).toBe('register');
      expect(message.payload['client-key']).toBeUndefined();
      reply({ id: message.id, type: 'response', payload: { pairingType: 'PROMPT', returnValue: true } });
      setTimeout(() => reply({ id: message.id, type: 'registered', payload: { 'client-key': 'abc123' } }), 10);
    });
    let prompted = false;
    await expect(tv.register(undefined, () => (prompted = true))).resolves.toBe('abc123');
    expect(prompted).toBe(true);
  });

  it('sends a saved key and registers without a prompt', async () => {
    const tv = await fakeTv((message, reply) => {
      expect(message.payload['client-key']).toBe('saved');
      reply({ id: message.id, type: 'registered', payload: { 'client-key': 'saved' } });
    });
    let prompted = false;
    await expect(tv.register('saved', () => (prompted = true))).resolves.toBe('saved');
    expect(prompted).toBe(false);
  });

  it('rejects when the user declines', async () => {
    const tv = await fakeTv((message, reply) => reply({ id: message.id, type: 'error', error: '403 User denied access' }));
    await expect(tv.register(undefined)).rejects.toThrow('pairing failed: 403 User denied access');
  });
});

describe('request', () => {
  it('matches replies to requests by id, even out of order', async () => {
    const queued: Array<() => void> = [];
    const tv = await fakeTv((message, reply) => {
      queued.push(() => reply({ id: message.id, type: 'response', payload: { returnValue: true, uri: message.uri } }));
      if (queued.length === 2) queued.reverse().forEach((send) => send());
    });
    const [first, second] = await Promise.all([tv.request('ssap://a'), tv.request('ssap://b')]);
    expect(first.uri).toBe('ssap://a');
    expect(second.uri).toBe('ssap://b');
  });

  it('rejects on an error message', async () => {
    const tv = await fakeTv((message, reply) => reply({ id: message.id, type: 'error', error: '401 insufficient permissions' }));
    await expect(tv.request('ssap://x')).rejects.toThrow('ssap://x: 401 insufficient permissions');
  });

  it('rejects when returnValue is false', async () => {
    const tv = await fakeTv((message, reply) =>
      reply({ id: message.id, type: 'response', payload: { returnValue: false, errorText: 'bad input' } }));
    await expect(tv.request('ssap://x')).rejects.toThrow('ssap://x: bad input');
  });

  it('times out when the TV never answers', async () => {
    const tv = await fakeTv(() => {});
    tv.requestTimeoutMs = 50;
    await expect(tv.request('ssap://slow')).rejects.toThrow('ssap://slow: timed out');
  });

  it('rejects pending requests when the connection drops', async () => {
    const tv = await fakeTv(() => server!.clients.forEach((socket) => socket.terminate()));
    await expect(tv.request('ssap://x')).rejects.toThrow();
  });
});
