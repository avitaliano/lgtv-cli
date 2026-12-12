# Status

## Done (2026-12-12)
- v0.1.0: setup, on, off, status, vol, input, apps, app, key, toast.
- Verified live on a 2022 webOS 22 TV over the nc transport: pairing, Wake-on-LAN (up in ~2 s),
  off (5-16 s), volume, app launch, remote keys, toast, ambiguous-name errors.
- Unit tests: SSAP client against a fake TV, magic packet, name matching, volume parsing.
- Packaging: compiled `dist/`, npm metadata, Homebrew formula template, agent skill, CI.
- Released v0.1.0: GitHub release, npm `lgtv-cli` (staged publish, approved), Homebrew
  `avitaliano/tap/lgtv`. Brew install verified against the TV.

## Next
- First automated release (v0.1.1) once the npm trusted publisher and tap token are set.
- Standalone binaries (Node single executable) so Homebrew needn't depend on Node.

## Blockers
- None.
