# Decisions

## 2026-12-12 SSAP over wss://:3001
webOS 22 answers only on 3001 (TLS, self-signed cert, not verified). Port 3000 accepts TCP but never
replies. The basic unsigned pairing manifest grants everything we use; firmware info
(`update/getCurrentSWInformation`) returns 401 and is out of scope.

## 2026-12-12 nc / perl transport
On macOS, Local Network privacy can block Node, Python and Docker from the LAN (`EHOSTUNREACH`,
`No route to host`) for processes not started from an app the user approved, such as background jobs
or a separate user account. Apple's own binaries aren't blocked. So with `transport: "nc"` the
WebSocket's TLS runs over a spawned `/usr/bin/nc host 3001`, and Wake-on-LAN uses `/usr/bin/perl`
(macOS `nc` can't broadcast). `setup` picks `direct` when Node gets through.

## 2026-12-12 Wake-on-LAN to every MAC
`setup` stores both Wi-Fi and wired MACs (from `connectionmanager/getinfo`); `on` wakes both, so it
works whichever link is in use. Broadcast to 255.255.255.255 and the /24 subnet broadcast, 3 times.
The TV is reachable ~2 s after the packet.

## 2026-12-12 `off` waits for the TV to go
The TV keeps answering for 5-16 s after `turnOff`; `off` waits until 3001 closes before reporting.
A turn-off sent while the TV is still booting is ignored by the TV.

## 2026-12-12 Build to JavaScript for distribution
Node refuses to strip types from files under `node_modules`, so the published package ships `dist/`
(compiled by `tsc -p tsconfig.build.json`, `.ts` imports rewritten to `.js`). In the repo,
`bin/lgtv` still runs `src/*.ts` directly. One runtime dependency: `ws`, because the built-in
WebSocket can't take a custom socket or skip certificate checks.

## 2026-12-12 Distribution: npm + Homebrew tap
npm (`lgtv-cli`) is the source package; the Homebrew formula in `avitaliano/homebrew-tap` installs
that same tarball from the GitHub release. Template: `packaging/homebrew/lgtv.rb`.

## 2026-12-13 Releases from a tag
`release.yml` runs on `v*` tags. npm publishes through trusted publishing (OIDC, provenance), so no
npm token lives in GitHub; the tag push is the human step. One `npm pack` tarball goes to npm, the
GitHub release and the formula's sha256. The formula is rendered from the template in this repo each
release, so the tap can't drift. The tap push uses a fine-grained token scoped to the tap repo.

## 2026-12-13 MCP server inside the CLI, hand-rolled
`lgtv mcp` serves the same `commands.ts` functions as MCP tools, so one install gives both. The
protocol surface is small (initialize, ping, tools/list, tools/call), so it's written by hand rather
than pulling in the SDK and its dependencies. Two transports: stdio for clients that spawn the
server, and stateless streamable HTTP (`POST /mcp`, JSON responses, no SSE or sessions) for clients
that can't, such as an agent in a Docker container that has no route to the LAN. HTTP binds to
loopback by default and always requires a bearer token (`mcp-token` next to the config): containers
reach the host through `host.docker.internal`, and an agent reading untrusted input shouldn't be the
only thing between the internet and the TV. Tool calls run one at a time. No setup tool: pairing
needs a person at the TV.
