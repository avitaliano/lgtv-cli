import * as commands from '../commands.ts';
import { KEYS } from '../pointer.ts';

export interface Tool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  run(args: Record<string, unknown>): Promise<string>;
}

const noArgs = { type: 'object', properties: {} };

function text(args: Record<string, unknown>, field: string): string {
  const value = args[field];
  if (typeof value !== 'string' || value.trim() === '') throw new Error(`"${field}" is required`);
  return value;
}

export const TOOLS: Tool[] = [
  {
    name: 'tv_status',
    description: 'Power state, what is showing (app or input), volume, mute and connected inputs. Fails with "TV unreachable" when the TV is off.',
    inputSchema: noArgs,
    run: () => commands.status(true),
  },
  {
    name: 'tv_power',
    description: 'Turn the TV on (Wake-on-LAN) or off. Waits until done. Only turn it off when asked: it is off for everyone watching.',
    inputSchema: {
      type: 'object',
      properties: { state: { type: 'string', enum: ['on', 'off'] } },
      required: ['state'],
    },
    run: async (args) => {
      if (args.state === 'on') return commands.on();
      if (args.state === 'off') return commands.off();
      throw new Error('"state" must be "on" or "off"');
    },
  },
  {
    name: 'tv_volume',
    description: 'Read or change the volume. level: a number 0-100, "up", "down", "mute" or "unmute"; omit to read. Ask before going above ~30.',
    inputSchema: {
      type: 'object',
      properties: { level: { type: ['string', 'integer'], description: '0-100, up, down, mute, unmute' } },
    },
    run: (args) => commands.volume(args.level === undefined ? undefined : String(args.level)),
  },
  {
    name: 'tv_inputs',
    description: 'List the TV inputs (HDMI etc.) as JSON, or switch to one by name (case-insensitive label or id, e.g. "hdmi2", "fire tv").',
    inputSchema: {
      type: 'object',
      properties: { name: { type: 'string', description: 'input to switch to; omit to list' } },
    },
    run: (args) => commands.input(typeof args.name === 'string' && args.name ? args.name : undefined, true),
  },
  {
    name: 'tv_apps',
    description: 'List installed apps as JSON (id and title).',
    inputSchema: noArgs,
    run: () => commands.apps(true),
  },
  {
    name: 'tv_launch_app',
    description: 'Launch an app by name (case-insensitive title or id; exact, then prefix, then substring), e.g. "netflix".',
    inputSchema: {
      type: 'object',
      properties: { name: { type: 'string' } },
      required: ['name'],
    },
    run: async (args) => commands.app(text(args, 'name')),
  },
  {
    name: 'tv_press_keys',
    description: 'Press remote buttons in order, e.g. ["DOWN", "DOWN", "ENTER"]. OK is an alias for ENTER.',
    inputSchema: {
      type: 'object',
      properties: {
        keys: { type: 'array', minItems: 1, items: { type: 'string', enum: [...KEYS, 'OK'] } },
      },
      required: ['keys'],
    },
    run: async (args) => {
      const keys = args.keys;
      if (!Array.isArray(keys) || keys.length === 0 || !keys.every((key) => typeof key === 'string')) {
        throw new Error('"keys" must be a non-empty list of key names');
      }
      return commands.key(keys);
    },
  },
  {
    name: 'tv_toast',
    description: 'Show a short notification message on the TV screen.',
    inputSchema: {
      type: 'object',
      properties: { message: { type: 'string' } },
      required: ['message'],
    },
    run: async (args) => commands.toast(text(args, 'message')),
  },
];
