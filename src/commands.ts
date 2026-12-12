import { loadConfig, saveConfig } from './config.ts';
import type { Config } from './config.ts';
import { findByName, parseVolume } from './match.ts';
import { pressKeys } from './pointer.ts';
import { SsapClient } from './ssap.ts';
import type { SocketFactory } from './ssap.ts';
import { detectTransport, isReachable, openSocket } from './transport.ts';
import type { Transport } from './transport.ts';
import { sendWol } from './wol.ts';

const PORT = 3001;

interface LaunchPoint { id: string; title: string }
interface Input { id: string; label: string; connected: boolean; appId: string }

function socketFactoryFor(transport: Transport): SocketFactory | undefined {
  return transport === 'nc' ? (host, port) => openSocket(host, port, 'nc') : undefined;
}

async function connect(host: string, transport: Transport): Promise<SsapClient> {
  try {
    return await SsapClient.connect(`wss://${host}:${PORT}/`, socketFactoryFor(transport));
  } catch {
    throw new Error(`TV unreachable at ${host}. Is it off? Try \`lgtv on\`.`);
  }
}

/** Connects with the saved pairing, runs fn, always disconnects. */
async function withTv<T>(fn: (tv: SsapClient, config: Config) => Promise<T>): Promise<T> {
  const config = loadConfig();
  const tv = await connect(config.host, config.transport);
  try {
    await tv.register(config.clientKey, () => {
      console.error('The TV is asking to pair again: accept the prompt on screen.');
    });
    return await fn(tv, config);
  } finally {
    tv.close();
  }
}

export async function setup(host: string): Promise<string> {
  const transport = await detectTransport(host, PORT);
  const tv = await connect(host, transport);
  try {
    const clientKey = await tv.register(undefined, () => console.log('Accept the pairing prompt on the TV…'));
    const info = await tv.request('ssap://com.webos.service.connectionmanager/getinfo');
    const macs = [info.wifiInfo?.macAddress, info.wiredInfo?.macAddress].filter(Boolean) as string[];
    const file = saveConfig({ host, macs, clientKey, transport });
    return `Paired with ${host} (transport: ${transport}, MACs: ${macs.join(', ')}). Saved to ${file}`;
  } finally {
    tv.close();
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Polls once a second until check() is true. Returns the seconds taken, or undefined on timeout. */
async function waitFor(check: () => Promise<boolean>, seconds: number): Promise<number | undefined> {
  for (let second = 1; second <= seconds; second++) {
    if (await check()) return second;
    await sleep(1000);
  }
  return undefined;
}

export async function on(): Promise<string> {
  const { host, macs, transport } = loadConfig();
  if (macs.length === 0) throw new Error('no MAC address saved: rerun `lgtv setup` while the TV is on');
  if (await isReachable(host, PORT, transport)) return 'TV is already on';
  await sendWol(macs, host, transport);
  const seconds = await waitFor(() => isReachable(host, PORT, transport), 30);
  if (seconds === undefined) {
    throw new Error('wake-on-LAN sent but the TV did not come up within 30s. Is "Turn on via Wi-Fi" enabled?');
  }
  return `TV on (${seconds}s)`;
}

export async function off(): Promise<string> {
  const { host, transport } = loadConfig();
  await withTv((tv) => tv.request('ssap://system/turnOff'));
  // The TV keeps answering for several seconds while it shuts down; report only once it's gone.
  const seconds = await waitFor(async () => !(await isReachable(host, PORT, transport)), 20);
  return seconds === undefined ? 'Turn-off sent, but the TV is still reachable after 20s' : `TV off (${seconds}s)`;
}

async function launchPoints(tv: SsapClient): Promise<LaunchPoint[]> {
  const { launchPoints } = await tv.request('ssap://com.webos.applicationManager/listLaunchPoints');
  return launchPoints.map(({ id, title }: LaunchPoint) => ({ id, title }));
}

async function inputs(tv: SsapClient): Promise<Input[]> {
  const { devices } = await tv.request('ssap://tv/getExternalInputList');
  return devices.map(({ id, label, connected, appId }: Input) => ({ id, label, connected, appId }));
}

export function status(json: boolean): Promise<string> {
  return withTv(async (tv, config) => {
    const power = await tv.request('ssap://com.webos.service.tvpower/power/getPowerState');
    const { appId } = await tv.request('ssap://com.webos.applicationManager/getForegroundAppInfo');
    const { volumeStatus } = await tv.request('ssap://audio/getVolume');
    const apps = await launchPoints(tv);
    const allInputs = await inputs(tv);
    const current = (appId === 'com.webos.app.home' ? 'Home' : undefined)
      ?? apps.find((app) => app.id === appId)?.title
      ?? allInputs.find((input) => input.appId === appId)?.label
      ?? appId;
    const result = {
      host: config.host,
      power: power.state,
      app: current,
      volume: volumeStatus.volume,
      muted: volumeStatus.muteStatus,
      connectedInputs: allInputs.filter((input) => input.connected).map((input) => input.label),
    };
    if (json) return JSON.stringify(result, null, 2);
    return [
      `TV       ${result.host}  ${result.power}`,
      `Showing  ${result.app}`,
      `Volume   ${result.volume}${result.muted ? ' (muted)' : ''}`,
      `Inputs   ${result.connectedInputs.join(', ') || 'none connected'}`,
    ].join('\n');
  });
}

export function volume(arg: string | undefined): Promise<string> {
  const action = parseVolume(arg);
  return withTv(async (tv) => {
    if (action.kind === 'up') await tv.request('ssap://audio/volumeUp');
    if (action.kind === 'down') await tv.request('ssap://audio/volumeDown');
    if (action.kind === 'set') await tv.request('ssap://audio/setVolume', { volume: action.level });
    if (action.kind === 'mute') await tv.request('ssap://audio/setMute', { mute: action.mute });
    const { volumeStatus } = await tv.request('ssap://audio/getVolume');
    return `Volume ${volumeStatus.volume}${volumeStatus.muteStatus ? ' (muted)' : ''}`;
  });
}

export function input(name: string | undefined, json: boolean): Promise<string> {
  return withTv(async (tv) => {
    const list = await inputs(tv);
    if (name === undefined) {
      if (json) return JSON.stringify(list, null, 2);
      return list.map((i) => `${i.label.padEnd(16)} ${i.id.padEnd(8)} ${i.connected ? 'connected' : '-'}`).join('\n');
    }
    const target = findByName(list, name, (i) => [i.label, i.id], 'input');
    await tv.request('ssap://tv/switchInput', { inputId: target.id });
    return `Switched to ${target.label}`;
  });
}

export function apps(json: boolean): Promise<string> {
  return withTv(async (tv) => {
    const list = await launchPoints(tv);
    if (json) return JSON.stringify(list, null, 2);
    return list.map((app) => `${app.title.padEnd(24)} ${app.id}`).join('\n');
  });
}

export function app(name: string): Promise<string> {
  return withTv(async (tv) => {
    const target = findByName(await launchPoints(tv), name, (a) => [a.title, a.id], 'app');
    await tv.request('ssap://system.launcher/launch', { id: target.id });
    return `Launched ${target.title}`;
  });
}

export function key(keys: string[]): Promise<string> {
  return withTv(async (tv, config) => {
    await pressKeys(tv, keys, socketFactoryFor(config.transport));
    return `Pressed ${keys.join(' ')}`;
  });
}

export function toast(message: string): Promise<string> {
  return withTv(async (tv) => {
    await tv.request('ssap://system.notifications/createToast', { message });
    return 'Toast shown';
  });
}
