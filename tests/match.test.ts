import { describe, expect, it } from 'vitest';
import { findByName, parseVolume } from '../src/match.ts';
import { normaliseKey } from '../src/pointer.ts';

const apps = [
  { id: 'netflix', title: 'Netflix' },
  { id: 'bbc.iplayer.3.0', title: 'BBC iPlayer' },
  { id: 'bbc.sounds.1.0', title: 'BBC Sounds' },
  { id: 'youtube.leanback.v4', title: 'YouTube' },
  { id: 'com.apple.appletv', title: 'Apple TV' },
];
const find = (query: string) => findByName(apps, query, (a) => [a.title, a.id], 'app').id;

describe('findByName', () => {
  it('matches title or id, case-insensitively', () => {
    expect(find('netflix')).toBe('netflix');
    expect(find('YOUTUBE')).toBe('youtube.leanback.v4');
    expect(find('com.apple.appletv')).toBe('com.apple.appletv');
  });

  it('prefers a prefix match over a substring match', () => {
    expect(find('n')).toBe('netflix'); // 'n' is also inside BBC Sounds and youtube.leanback
  });

  it('lists candidates when ambiguous', () => {
    expect(() => find('bbc')).toThrow('"bbc" matches several apps: BBC iPlayer, BBC Sounds');
  });

  it('lists everything when nothing matches', () => {
    expect(() => find('hulu')).toThrow('no app matches "hulu". Available: Netflix');
  });
});

describe('parseVolume', () => {
  it('parses every form', () => {
    expect(parseVolume(undefined)).toEqual({ kind: 'get' });
    expect(parseVolume('15')).toEqual({ kind: 'set', level: 15 });
    expect(parseVolume('up')).toEqual({ kind: 'up' });
    expect(parseVolume('-')).toEqual({ kind: 'down' });
    expect(parseVolume('mute')).toEqual({ kind: 'mute', mute: true });
    expect(parseVolume('unmute')).toEqual({ kind: 'mute', mute: false });
  });

  it('rejects out-of-range and junk', () => {
    expect(() => parseVolume('101')).toThrow('volume must be');
    expect(() => parseVolume('loud')).toThrow('volume must be');
  });
});

describe('normaliseKey', () => {
  it('upper-cases and resolves aliases', () => {
    expect(normaliseKey('up')).toBe('UP');
    expect(normaliseKey('ok')).toBe('ENTER');
  });

  it('rejects unknown keys', () => {
    expect(() => normaliseKey('jump')).toThrow('unknown key "jump"');
  });
});
