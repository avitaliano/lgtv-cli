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
```
Names match case-insensitively on the label or id: exact match, then prefix, then substring.
Ambiguous names list the candidates.

## For AI agents
`skills/lgtv/SKILL.md` is an [Agent Skill](https://agentskills.io) describing how to drive the TV
with this CLI. Copy the `skills/lgtv` folder into your agent's skills directory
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
1. Bump `version` in `package.json`, commit, `git tag vX.Y.Z && git push --tags`.
2. `npm publish` (builds `dist/` first) and `npm pack`.
3. `gh release create vX.Y.Z lgtv-cli-X.Y.Z.tgz`.
4. In `avitaliano/homebrew-tap`, update `Formula/lgtv.rb`: `url` and `sha256`
   (`shasum -a 256 lgtv-cli-X.Y.Z.tgz`). Template: `packaging/homebrew/lgtv.rb`.

## License
MIT
