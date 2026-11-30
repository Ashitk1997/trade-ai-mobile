import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, '..', 'assets', 'sounds');
const webDir = path.join(__dirname, '..', '..', 'trade-ai-web', 'public', 'sounds');

const profiles = [
  { name: 'notif_default', freq: 440, ms: 220 },
  { name: 'notif_error', freq: 220, ms: 320 },
  { name: 'notif_warn', freq: 330, ms: 280 },
  { name: 'notif_success', freq: 523, ms: 180 },
  { name: 'notif_trade', freq: 659, ms: 240 },
];

function writeToneWav(filePath, freqHz, durationMs) {
  const sampleRate = 22050;
  const numSamples = Math.floor((sampleRate * durationMs) / 1000);
  const dataSize = numSamples * 2;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < numSamples; i += 1) {
    const t = i / sampleRate;
    const envelope = Math.min(1, i / (sampleRate * 0.02)) * Math.max(0, 1 - i / numSamples);
    const sample = Math.sin(2 * Math.PI * freqHz * t) * envelope * 0.35;
    buffer.writeInt16LE(Math.max(-32767, Math.min(32767, Math.floor(sample * 32767))), 44 + i * 2);
  }

  writeFileSync(filePath, buffer);
}

mkdirSync(outDir, { recursive: true });
mkdirSync(webDir, { recursive: true });

for (const p of profiles) {
  const file = `${p.name}.wav`;
  writeToneWav(path.join(outDir, file), p.freq, p.ms);
  writeToneWav(path.join(webDir, file), p.freq, p.ms);
  console.log('wrote', file);
}