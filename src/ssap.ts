import type { Duplex } from 'node:stream';
import tls from 'node:tls';
import WebSocket from 'ws';

// SSAP: LG's "second screen" protocol, JSON messages over a WebSocket (wss://<tv>:3001).

export type Payload = Record<string, any>;

interface Message {
  id?: string;
  type: string;
  payload?: Payload;
  error?: string;
}

interface Pending {
  handle: (message: Message) => void;
  reject: (error: Error) => void;
  timer: NodeJS.Timeout;
}

/** Opens the raw byte stream to host:port. TLS is layered on top by the client. */
export type SocketFactory = (host: string, port: number) => Duplex;

const PERMISSIONS = [
  'LAUNCH', 'LAUNCH_WEBAPP', 'APP_TO_APP', 'CONTROL_AUDIO', 'CONTROL_DISPLAY', 'CONTROL_INPUT_TV',
  'CONTROL_POWER', 'CONTROL_INPUT_MEDIA_PLAYBACK', 'CONTROL_MOUSE_AND_KEYBOARD', 'READ_APP_STATUS',
  'READ_CURRENT_CHANNEL', 'READ_INPUT_DEVICE_LIST', 'READ_INSTALLED_APPS', 'READ_NETWORK_STATE',
  'READ_RUNNING_APPS', 'READ_POWER_STATE', 'READ_SETTINGS', 'WRITE_NOTIFICATION_TOAST',
];

export function openWebSocket(url: string, socketFactory?: SocketFactory): WebSocket {
  if (!socketFactory) return new WebSocket(url, { rejectUnauthorized: false });
  const { hostname, port } = new URL(url);
  // The TV's certificate is self-signed, so it isn't verified.
  const createConnection = () =>
    tls.connect({ socket: socketFactory(hostname, Number(port)), rejectUnauthorized: false });
  return new WebSocket(url, { createConnection } as WebSocket.ClientOptions);
}

export function waitForOpen(ws: WebSocket, timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.terminate();
      reject(new Error('connection timed out'));
    }, timeoutMs);
    ws.once('open', () => {
      clearTimeout(timer);
      resolve();
    });
    ws.once('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

export class SsapClient {
  private readonly ws: WebSocket;
  private readonly pending = new Map<string, Pending>();
  private nextId = 0;
  requestTimeoutMs = 10_000;

  constructor(ws: WebSocket) {
    this.ws = ws;
    ws.on('message', (data) => this.onMessage(String(data)));
    ws.on('close', () => this.failAll(new Error('connection closed')));
    ws.on('error', (error) => this.failAll(error));
  }

  static async connect(url: string, socketFactory?: SocketFactory, timeoutMs = 8000): Promise<SsapClient> {
    const ws = openWebSocket(url, socketFactory);
    await waitForOpen(ws, timeoutMs);
    return new SsapClient(ws);
  }

  /** Pairs (or re-pairs with a saved key). Resolves with the client key to store. */
  register(clientKey: string | undefined, onPrompt: () => void = () => {}, timeoutMs = 60_000): Promise<string> {
    const payload = {
      forcePairing: false,
      pairingType: 'PROMPT',
      ...(clientKey && { 'client-key': clientKey }),
      manifest: { manifestVersion: 1, appVersion: '1.0', permissions: PERMISSIONS },
    };
    return this.send('register', undefined, payload, timeoutMs, (message, resolve, reject) => {
      if (message.type === 'registered') return resolve(message.payload?.['client-key']);
      if (message.type === 'error') return reject(new Error(`pairing failed: ${message.error}`));
      if (message.payload?.pairingType === 'PROMPT') onPrompt();
    });
  }

  request(uri: string, payload?: Payload): Promise<Payload> {
    return this.send('request', uri, payload, this.requestTimeoutMs, (message, resolve, reject) => {
      if (message.type === 'error') return reject(new Error(`${uri}: ${message.error}`));
      if (message.payload?.returnValue === false) {
        const reason = message.payload.errorText ?? message.payload.errorCode ?? 'failed';
        return reject(new Error(`${uri}: ${reason}`));
      }
      resolve(message.payload ?? {});
    });
  }

  close(): void {
    this.ws.close();
  }

  private send<T>(
    type: string,
    uri: string | undefined,
    payload: Payload | undefined,
    timeoutMs: number,
    handle: (message: Message, resolve: (value: T) => void, reject: (error: Error) => void) => void,
  ): Promise<T> {
    const id = `${type}_${this.nextId++}`;
    return new Promise<T>((resolve, reject) => {
      const finish = () => {
        clearTimeout(this.pending.get(id)?.timer);
        this.pending.delete(id);
      };
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`${uri ?? type}: timed out`));
      }, timeoutMs);
      this.pending.set(id, {
        timer,
        reject,
        handle: (message) =>
          handle(
            message,
            (value) => (finish(), resolve(value)),
            (error) => (finish(), reject(error)),
          ),
      });
      this.ws.send(JSON.stringify({ id, type, uri, payload }));
    });
  }

  private onMessage(raw: string): void {
    let message: Message;
    try {
      message = JSON.parse(raw);
    } catch {
      return;
    }
    if (message.id) this.pending.get(message.id)?.handle(message);
  }

  private failAll(error: Error): void {
    for (const [id, entry] of this.pending) {
      clearTimeout(entry.timer);
      this.pending.delete(id);
      entry.reject(error);
    }
  }
}
