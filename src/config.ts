import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Transport } from './transport.ts';

export interface Config {
  host: string;
  macs: string[];
  clientKey: string;
  transport: Transport;
}

export function configPath(): string {
  return process.env.LGTV_CONFIG ?? path.join(os.homedir(), '.config', 'lgtv', 'config.json');
}

export function loadConfig(): Config {
  const file = configPath();
  if (!fs.existsSync(file)) throw new Error('not set up yet: run `lgtv setup <tv-ip>` first');
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

export function saveConfig(config: Config): string {
  const file = configPath();
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  fs.writeFileSync(file, JSON.stringify(config, null, 2) + '\n', { mode: 0o600 });
  return file;
}
