# Status

## Done (2026-12-12)
- v0.1.0: setup, on, off, status, vol, input, apps, app, key, toast.
- Verified live on a 2022 webOS 22 TV over the nc transport: pairing, Wake-on-LAN (up in ~2 s),
  off (5-16 s), volume, app launch, remote keys, toast, ambiguous-name errors.
- Unit tests: SSAP client against a fake TV, magic packet, name matching, volume parsing.
- Packaging: compiled `dist/`, npm metadata, Homebrew formula template, agent skill, CI.

## Next
- Publish to npm; first GitHub release; create the Homebrew tap.
- Automate releases (tag → npm publish + release asset + formula bump).
- Standalone binaries (Node single executable) so Homebrew needn't depend on Node.

## Blockers
- None.
