export type DecodedWav = {
  sampleRate: number;
  channelCount: number;
  samples: Float32Array;
  pcm16: Buffer;
};

export function decodePcm16Wav(buffer: Buffer): DecodedWav {
  if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error('Expected WAV RIFF/WAVE file');
  }

  let offset = 12;
  let fmt: { audioFormat: number; channelCount: number; sampleRate: number; bitsPerSample: number } | undefined;
  let dataStart = -1;
  let dataSize = 0;

  while (offset + 8 <= buffer.length) {
    const id = buffer.toString('ascii', offset, offset + 4);
    const size = buffer.readUInt32LE(offset + 4);
    const start = offset + 8;

    if (id === 'fmt ') {
      fmt = {
        audioFormat: buffer.readUInt16LE(start),
        channelCount: buffer.readUInt16LE(start + 2),
        sampleRate: buffer.readUInt32LE(start + 4),
        bitsPerSample: buffer.readUInt16LE(start + 14)
      };
    } else if (id === 'data') {
      dataStart = start;
      dataSize = size;
      break;
    }
    offset = start + size + (size % 2);
  }

  if (!fmt) throw new Error('WAV fmt chunk missing');
  if (dataStart < 0) throw new Error('WAV data chunk missing');
  if (fmt.audioFormat !== 1) throw new Error(`Only PCM WAV is supported, got audioFormat=${fmt.audioFormat}`);
  if (fmt.bitsPerSample !== 16) throw new Error(`Only 16-bit PCM WAV is supported, got ${fmt.bitsPerSample}`);

  const bytesPerSample = 2;
  const frameCount = Math.floor(dataSize / (bytesPerSample * fmt.channelCount));
  const samples = new Float32Array(frameCount);
  const pcm16 = Buffer.alloc(frameCount * 2);

  for (let i = 0; i < frameCount; i++) {
    let sum = 0;
    for (let ch = 0; ch < fmt.channelCount; ch++) {
      const idx = dataStart + (i * fmt.channelCount + ch) * bytesPerSample;
      sum += buffer.readInt16LE(idx) / 32768;
    }
    const mono = sum / fmt.channelCount;
    samples[i] = mono;
    pcm16.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(mono * 32767))), i * 2);
  }

  return {
    sampleRate: fmt.sampleRate,
    channelCount: fmt.channelCount,
    samples,
    pcm16
  };
}
