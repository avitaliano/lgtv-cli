# lgtv-cli

Command-line remote for LG webOS TVs. It talks to the TV over LG's local SSAP API (the same one the
LG app and Home Assistant use) and wakes it with Wake-on-LAN. No root, no cloud, one dependency.

Tested on a 2022 LG TV running webOS 22.

## Install
```sh
brew install avitaliano/tap/lgtv     # Homebrew
npx lgtv-cli status                  # or run from npm without installing
```
Requires Node 20+.

## Setup
```sh
lgtv setup 192.168.1.50      # your TV's IP; accept the pairing prompt on the TV
```
`setup` saves the TV's address, MAC addresses and pairing key to `~/.config/lgtv/config.json`
(mode 600; override the path with `LGTV_CONFIG`). Give the TV a fixed IP (a DHCP reservation on
your router) so the saved address stays valid.

On the TV, enable *Settings → General → Devices → External Devices → TV On With Mobile → Turn on
via Wi-Fi*, or `lgtv on` can't wake it.

## Commands
```
lgtv on | off | status [--json]
lgtv vol [0-100|up|down|mute|unmute]
lgtv input [name] [--json]    # list, or switch: lgtv input hdmi2
lgtv apps [--json]            # installed apps
lgtv app <name>               # lgtv app netflix
lgtv key <key>...             # lgtv key down down ok; lgtv key home
lgtv toast "<message>"
lgtv mcp [--http [host:port]]  # MCP server for AI agents (see below)
```
Names match case-insensitively on the label or id: exact match, then prefix, then substring.
Ambiguous names list the candidates.

## For AI agents
**MCP server.** `lgtv mcp` exposes the TV as [MCP](https://modelcontextprotocol.io) tools:
`tv_status`, `tv_power`, `tv_volume`, `tv_inputs`, `tv_apps`, `tv_launch_app`, `tv_press_keys`,
`tv_toast`. Pairing stays a human step (`lgtv setup`), so there is no setup tool.

- Local clients (stdio): the client starts the server itself.
  ```sh
  claude mcp add lgtv -- lgtv mcp
  ```
- Agents in containers or on other hosts (streamable HTTP):
  ```sh
  lgtv mcp --http                  # listens on 127.0.0.1:8765; or --http 0.0.0.0:8765
  lgtv mcp token                   # bearer token, created on first use (mode 600)
  ```
  Point the client at `http://<host>:8765/mcp` with `Authorization: Bearer <token>`. From a Docker
  container on the same machine that is `http://host.docker.internal:8765/mcp`.

**Agent Skill.** `skills/lgtv/SKILL.md` is an [Agent Skill](https://agentskills.io) describing how
to drive the TV with the CLI. Copy the `skills/lgtv` folder into your agent's skills directory
(e.g. `~/.claude/skills/`).

## macOS Local Network privacy
If Node can't reach the TV (`EHOSTUNREACH`), `setup` falls back to the `nc` transport: traffic goes
through Apple's `/usr/bin/nc` and Wake-on-LAN through `/usr/bin/perl`, which aren't blocked.
See `docs/decisions.md`.

## Development
```sh
npm install
./bin/lgtv status     # runs the TypeScript source directly (Node 23.6+)
npm test              # vitest
npm run typecheck
npm run build         # dist/ for publishing
```

## Releasing
```sh
npm version patch            # or minor/major: bumps package.json, commits, tags vX.Y.Z
git push --follow-tags
```
The tag triggers `.github/workflows/release.yml`: tests, packs one tarball, publishes it to npm
(trusted publishing), attaches it to a GitHub release, and renders `packaging/homebrew/lgtv.rb`
into `avitaliano/homebrew-tap`.

One-time setup: an npm trusted publisher for this repo and workflow `release.yml`
(npmjs.com, package Settings), and a `HOMEBREW_TAP_TOKEN` secret: a fine-grained token with
Contents read/write on `avitaliano/homebrew-tap` only.

## License
MIT
