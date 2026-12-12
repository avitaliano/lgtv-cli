import { spawn } from 'node:child_process';
import dgram from 'node:dgram';
import type { Transport } from './transport.ts';

/** Wake-on-LAN magic packet: 6 x 0xFF, then the MAC 16 times (102 bytes). */
export function magicPacket(mac: string): Buffer {
  const hex = mac.replace(/[:-]/g, '').toLowerCase();
  if (!/^[0-9a-f]{12}$/.test(hex)) throw new Error(`invalid MAC address: ${mac}`);
  const macBytes = Buffer.from(hex, 'hex');
  return Buffer.concat([Buffer.alloc(6, 0xff), ...Array.from({ length: 16 }, () => macBytes)]);
}

/** Broadcast targets: the limited broadcast plus the TV's /24 subnet broadcast. */
export function broadcastTargets(host: string): string[] {
  const subnet = host.replace(/\.\d+$/, '.255');
  return subnet === host ? ['255.255.255.255'] : ['255.255.255.255', subnet];
}

const REPEATS = 3;
const PORT = 9;

export async function sendWol(macs: string[], host: string, transport: Transport): Promise<void> {
  const packets = macs.map(magicPacket);
  const targets = broadcastTargets(host);
  if (transport === 'nc') return sendWithPerl(packets, targets);
  return sendWithNode(packets, targets);
}

async function sendWithNode(packets: Buffer[], targets: string[]): Promise<void> {
  const socket = dgram.createSocket('udp4');
  await new Promise<void>((resolve) => socket.bind(() => resolve()));
  socket.setBroadcast(true);
  try {
    for (let i = 0; i < REPEATS; i++) {
      for (const packet of packets) {
        for (const target of targets) {
          await new Promise<void>((resolve, reject) =>
            socket.send(packet, PORT, target, (error) => (error ? reject(error) : resolve())),
          );
        }
      }
    }
  } finally {
    socket.close();
  }
}

// macOS's nc can't broadcast and Node may be blocked from the LAN, but Apple's perl can do both.
const PERL_SCRIPT = `
use strict; use Socket;
my ($repeats, $port, $targets, @packets) = @ARGV;
socket(my $s, PF_INET, SOCK_DGRAM, getprotobyname('udp')) or die "socket: $!\\n";
setsockopt($s, SOL_SOCKET, SO_BROADCAST, 1) or die "broadcast: $!\\n";
for (1..$repeats) { for my $hex (@packets) { for my $t (split /,/, $targets) {
  defined send($s, pack('H*', $hex), 0, sockaddr_in($port, inet_aton($t))) or die "send to $t: $!\\n";
}}}
`;

function sendWithPerl(packets: Buffer[], targets: string[]): Promise<void> {
  const args = ['-e', PERL_SCRIPT, String(REPEATS), String(PORT), targets.join(','), ...packets.map((p) => p.toString('hex'))];
  return new Promise((resolve, reject) => {
    let stderr = '';
    const child = spawn('/usr/bin/perl', args, { stdio: ['ignore', 'ignore', 'pipe'] });
    child.stderr.on('data', (chunk) => (stderr += chunk));
    child.on('error', reject);
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`wake-on-LAN failed: ${stderr.trim()}`))));
  });
}
