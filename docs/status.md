# Status

## Done (2026-12-12)
- v0.1.0: setup, on, off, status, vol, input, apps, app, key, toast.
- Verified live on a 2022 webOS 22 TV over the nc transport: pairing, Wake-on-LAN (up in ~2 s),
  off (5-16 s), volume, app launch, remote keys, toast, ambiguous-name errors.
- Unit tests: SSAP client against a fake TV, magic packet, name matching, volume parsing.
- Packaging: compiled `dist/`, npm metadata, Homebrew formula template, agent skill, CI.
- Released v0.1.0: GitHub release, npm `lgtv-cli` (staged publish, approved), Homebrew
  `avitaliano/tap/lgtv`. Brew install verified against the TV.

## Done (2026-12-13)
- `lgtv mcp`: MCP server (stdio + bearer-token HTTP), 8 tools. Verified live over stdio and HTTP.

## Next
- Release v0.2.0 (`npm version minor && git push --follow-tags`) once the npm trusted publisher
  and tap token are set.
- Hermes: run `lgtv mcp --http` as a launchd job and register it in Hermes.
- Standalone binaries (Node single executable) so Homebrew needn't depend on Node.

## Blockers
- None.
