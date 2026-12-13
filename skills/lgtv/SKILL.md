---
name: lgtv
description: Control an LG webOS TV from the command line with the `lgtv` CLI - power on/off, volume, switch inputs, launch apps, press remote buttons, show on-screen messages, read what's playing. Use when asked to turn the TV on or off, change volume or input, open an app (Netflix, YouTube...), or notify someone on the TV.
---

# lgtv

`lgtv` drives an LG webOS TV on the local network. It must already be paired (`lgtv setup <ip>`,
which needs someone at the TV to accept a prompt). If a command says "not set up yet", ask the user
to run setup; don't run it yourself unless they're at the TV.

If the `lgtv` MCP tools (`tv_status`, `tv_power`, ...) are available, use them instead of the
shell; the same rules below apply.

## Commands
| Goal | Command |
|---|---|
| Turn on / off | `lgtv on`, `lgtv off` (both wait until done) |
| What's on, volume, power | `lgtv status --json` |
| Volume | `lgtv vol` (read), `lgtv vol 15`, `lgtv vol up\|down\|mute\|unmute` |
| Inputs | `lgtv input --json` (list), `lgtv input <name>` (switch) |
| Apps | `lgtv apps --json` (list), `lgtv app <name>` (launch) |
| Remote buttons | `lgtv key <key>...`, e.g. `lgtv key down down ok`, `lgtv key home` |
| On-screen message | `lgtv toast "<message>"` |

Keys: up down left right ok back exit home menu info guide, red green yellow blue, play pause stop
rewind fastforward, volumeup volumedown mute, channelup channeldown, 0-9.

## How to use it well
- Prefer `--json` when you need to read state; parse it rather than the text output.
- Names match case-insensitively on label or id (exact, then prefix, then substring). On
  "matches several", pick the intended one from the listed candidates and retry with a longer name.
  On "no app matches", the error lists everything available.
- "TV unreachable" means it's off or asleep: run `lgtv on`, then retry the command.
- Check before acting when it matters: `lgtv status --json` shows the current app/input and volume.
- Don't raise the volume a lot in one step; people may be in the room. Ask before going above ~30.
- `lgtv off` turns the TV off for everyone watching; only do it when asked.
- Exit code is 0 on success, 1 on error (message on stderr, prefixed `lgtv:`).
