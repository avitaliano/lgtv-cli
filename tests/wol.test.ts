import { describe, expect, it } from 'vitest';
import { broadcastTargets, magicPacket } from '../src/wol.ts';

describe('magicPacket', () => {
  it('is 6 x FF followed by the MAC 16 times', () => {
    const packet = magicPacket('AA:BB:CC:DD:EE:FF');
    expect(packet.length).toBe(102);
    expect(packet.subarray(0, 6).toString('hex')).toBe('ffffffffffff');
    for (let i = 0; i < 16; i++) {
      expect(packet.subarray(6 + i * 6, 12 + i * 6).toString('hex')).toBe('aabbccddeeff');
    }
  });

  it('accepts dashes and lower case', () => {
    expect(magicPacket('aa-bb-cc-dd-ee-ff')).toEqual(magicPacket('AA:BB:CC:DD:EE:FF'));
  });

  it('rejects malformed MACs', () => {
    expect(() => magicPacket('AA:BB:CC:DD:EE')).toThrow('invalid MAC address');
    expect(() => magicPacket('ZZ:BB:CC:DD:EE:FF')).toThrow('invalid MAC address');
  });
});

describe('broadcastTargets', () => {
  it('adds the /24 subnet broadcast', () => {
    expect(broadcastTargets('192.168.1.50')).toEqual(['255.255.255.255', '192.168.1.255']);
  });
});
