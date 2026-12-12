/**
 * Finds one item by a user-typed name: exact id or label first, then prefix, then substring.
 * Case-insensitive. Throws with the candidates when nothing or more than one thing matches.
 */
export function findByName<T>(items: T[], query: string, fields: (item: T) => string[], noun: string): T {
  const q = query.trim().toLowerCase();
  const values = (item: T) => fields(item).map((value) => value.toLowerCase());
  const tiers = [
    items.filter((item) => values(item).some((value) => value === q)),
    items.filter((item) => values(item).some((value) => value.startsWith(q))),
    items.filter((item) => values(item).some((value) => value.includes(q))),
  ];
  for (const matches of tiers) {
    if (matches.length === 1) return matches[0];
    if (matches.length > 1) {
      const names = matches.map((item) => fields(item)[0]).join(', ');
      throw new Error(`"${query}" matches several ${noun}s: ${names}`);
    }
  }
  const all = items.map((item) => fields(item)[0]).join(', ');
  throw new Error(`no ${noun} matches "${query}". Available: ${all}`);
}

export type VolumeAction =
  | { kind: 'get' }
  | { kind: 'set'; level: number }
  | { kind: 'up' }
  | { kind: 'down' }
  | { kind: 'mute'; mute: boolean };

export function parseVolume(arg: string | undefined): VolumeAction {
  if (arg === undefined) return { kind: 'get' };
  const word = arg.toLowerCase();
  if (word === 'up' || word === '+') return { kind: 'up' };
  if (word === 'down' || word === '-') return { kind: 'down' };
  if (word === 'mute') return { kind: 'mute', mute: true };
  if (word === 'unmute') return { kind: 'mute', mute: false };
  if (/^\d+$/.test(word) && Number(word) <= 100) return { kind: 'set', level: Number(word) };
  throw new Error(`volume must be 0-100, up, down, mute or unmute (got "${arg}")`);
}
