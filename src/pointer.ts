import type { SocketFactory, SsapClient } from './ssap.ts';
import { openWebSocket, waitForOpen } from './ssap.ts';

export const KEYS = [
  'UP', 'DOWN', 'LEFT', 'RIGHT', 'ENTER', 'BACK', 'EXIT', 'HOME', 'MENU', 'INFO', 'GUIDE',
  'RED', 'GREEN', 'YELLOW', 'BLUE', 'PLAY', 'PAUSE', 'STOP', 'REWIND', 'FASTFORWARD',
  'VOLUMEUP', 'VOLUMEDOWN', 'MUTE', 'CHANNELUP', 'CHANNELDOWN',
  '0', '1', '2', '3', '4', '5', '6', '7', '8', '9',
];

const ALIASES: Record<string, string> = { OK: 'ENTER', SELECT: 'ENTER' };

export function normaliseKey(name: string): string {
  const key = name.toUpperCase();
  const resolved = ALIASES[key] ?? key;
  if (!KEYS.includes(resolved)) throw new Error(`unknown key "${name}". Keys: ${KEYS.join(' ').toLowerCase()}`);
  return resolved;
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Presses remote buttons through the TV's pointer-input socket (a second WebSocket). */
export async function pressKeys(tv: SsapClient, keys: string[], socketFactory?: SocketFactory): Promise<void> {
  const names = keys.map(normaliseKey);
  const { socketPath } = await tv.request('ssap://com.webos.service.networkinput/getPointerInputSocket');
  const ws = openWebSocket(socketPath, socketFactory);
  await waitForOpen(ws, 8000);
  for (const name of names) {
    ws.send(`type:button\nname:${name}\n\n`);
    await pause(150);
  }
  ws.close();
}
