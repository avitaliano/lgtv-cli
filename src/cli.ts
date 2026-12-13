#!/usr/bin/env node
import fs from 'node:fs';
import { parseArgs } from 'node:util';
import * as commands from './commands.ts';
import { createHttpServer, loadOrCreateToken, parseListen, tokenPath } from './mcp/http.ts';
import { createServer } from './mcp/protocol.ts';
import { serveStdio } from './mcp/stdio.ts';
import { TOOLS } from './mcp/tools.ts';

// package.json sits one level up from both src/ and dist/.
function version(): string {
  return JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
}

const HELP = `lgtv: remote control for LG webOS TVs

Usage: lgtv <command> [args] [--json]   (lgtv --version)

  setup <ip>            pair with the TV (accept the prompt on screen) and save config
  on                    wake the TV (Wake-on-LAN)
  off                   turn the TV off
  status                power, current app, volume, connected inputs
  vol [n|up|down|mute|unmute]
  input [name]          list inputs, or switch (e.g. lgtv input fire)
  apps                  list installed apps
  app <name>            launch an app (e.g. lgtv app netflix)
  key <key>...          press remote buttons (up down left right ok back home red green ...)
  toast <message>       show a notification on screen
  mcp                   MCP server for AI agents over stdio
  mcp --http [host:port]  MCP over HTTP (default 127.0.0.1:8765, bearer token required)
  mcp token             print the HTTP bearer token (created on first use)

Config: ~/.config/lgtv/config.json (override with LGTV_CONFIG)`;

function required(value: string | undefined, usage: string): string {
  if (!value) throw new Error(`usage: lgtv ${usage}`);
  return value;
}

async function mcp(args: string[], useHttp: boolean): Promise<string | undefined> {
  if (args[0] === 'token') return loadOrCreateToken();
  const server = createServer(TOOLS, version());
  if (!useHttp) {
    await serveStdio(server);
    return undefined;
  }
  const { host, port } = parseListen(args[0]);
  const httpServer = createHttpServer(server, loadOrCreateToken());
  await new Promise<void>((resolve, reject) => {
    httpServer.once('error', reject);
    httpServer.listen(port, host, resolve);
  });
  console.error(`lgtv MCP listening on http://${host}:${port}/mcp (token: ${tokenPath()})`);
  await new Promise(() => {}); // serve until killed
  return undefined;
}

async function run(argv: string[]): Promise<string | undefined> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      json: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
      http: { type: 'boolean' },
    },
  });
  const [command, ...rest] = positionals;
  const json = values.json ?? false;
  if (values.version || command === 'version') return version();
  if (values.help || !command || command === 'help') return HELP;

  switch (command) {
    case 'setup': return commands.setup(required(rest[0], 'setup <tv-ip>'));
    case 'on': return commands.on();
    case 'off': return commands.off();
    case 'status': return commands.status(json);
    case 'vol':
    case 'volume': return commands.volume(rest[0]);
    case 'input': return commands.input(rest[0], json);
    case 'apps': return commands.apps(json);
    case 'app': return commands.app(required(rest.join(' '), 'app <name>'));
    case 'key': return rest.length ? commands.key(rest) : Promise.reject(new Error('usage: lgtv key <key>...'));
    case 'toast': return commands.toast(required(rest.join(' '), 'toast <message>'));
    case 'mcp': return mcp(rest, values.http ?? false);
    default: throw new Error(`unknown command "${command}". Run \`lgtv help\`.`);
  }
}

try {
  const output = await run(process.argv.slice(2));
  if (output !== undefined) console.log(output);
  process.exit(0);
} catch (error) {
  console.error(`lgtv: ${error instanceof Error ? error.message : error}`);
  process.exit(1);
}
