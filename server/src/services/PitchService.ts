import { clamp } from '../utils/text';
import { decodePcm16Wav } from '../utils/wav';

export type ToneDebug = {
  f0Track: number[];
  voicedRatio: number;
  syllableContours: Array<{
    tone: number;
    slope: number;
    dip: number;
    score: number;
    first: number;
    mid: number;
    last: number;
  }>;
};

function rms(frame: Float32Array): number {
  let sum = 0;
  for (const x of frame) sum += x * x;
  return Math.sqrt(sum / Math.max(1, frame.length));
}

function estimateF0(frame: Float32Array, sampleRate: number): number | null {
  const energy = rms(frame);
  if (energy < 0.015) return null;

  const minHz = 75;
  const maxHz = 450;
  const minLag = Math.floor(sampleRate / maxHz);
  const maxLag = Math.floor(sampleRate / minHz);

  let bestLag = 0;
  let bestCorr = 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let corr = 0;
    let norm1 = 0;
    let norm2 = 0;
    for (let i = 0; i < frame.length - lag; i++) {
      const a = frame[i];
      const b = frame[i + lag];
      corr += a * b;
      norm1 += a * a;
      norm2 += b * b;
    }
    const normalized = corr / Math.sqrt((norm1 || 1) * (norm2 || 1));
    if (normalized > bestCorr) {
      bestCorr = normalized;
      bestLag = lag;
    }
  }

  if (bestCorr < 0.35 || bestLag === 0) return null;
  return sampleRate / bestLag;
}

function interpolateMissing(track: Array<number | null>): number[] {
  const known = track.filter((x): x is number => x !== null);
  const fallback = known.length ? known.reduce((a, b) => a + b, 0) / known.length : 180;
  const out = track.map((x) => x ?? fallback);

  for (let i = 0; i < out.length; i++) {
    if (track[i] !== null) continue;
    let left = i - 1;
    while (left >= 0 && track[left] === null) left--;
    let right = i + 1;
    while (right < track.length && track[right] === null) right++;
    if (left >= 0 && right < track.length) {
      const ratio = (i - left) / (right - left);
      out[i] = out[left] + (out[right] - out[left]) * ratio;
    }
  }
  return out;
}

function scoreTone(tone: number, segment: number[]): { score: number; slope: number; dip: number; first: number; mid: number; last: number } {
  if (segment.length < 3) return { score: 60, slope: 0, dip: 0, first: 0, mid: 0, last: 0 };

  const first = median(segment.slice(0, Math.max(1, Math.floor(segment.length * 0.25))));
  const mid = median(segment.slice(Math.floor(segment.length * 0.35), Math.max(Math.floor(segment.length * 0.65), Math.floor(segment.length * 0.35) + 1)));
  const last = median(segment.slice(Math.floor(segment.length * 0.75)));
  const base = Math.max(1, median(segment));
  const slope = (last - first) / base;
  const dip = ((first + last) / 2 - mid) / base;

  if (tone === 1) return { score: clamp(100 - Math.abs(slope) * 220), slope, dip, first, mid, last };
  if (tone === 2) return { score: clamp(55 + Math.max(0, slope) * 220 - Math.max(0, -slope) * 120), slope, dip, first, mid, last };
  if (tone === 3) return { score: clamp(55 + Math.max(0, dip) * 260 + Math.max(0, -slope) * 20), slope, dip, first, mid, last };
  if (tone === 4) return { score: clamp(55 + Math.max(0, -slope) * 240 - Math.max(0, slope) * 120), slope, dip, first, mid, last };
  return { score: 80, slope, dip, first, mid, last };
}

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export class PitchService {
  scoreTonePattern(wavBuffer: Buffer, tonePattern: number[]): { toneScore: number; fluencyScore: number; debug: ToneDebug } {
    const decoded = decodePcm16Wav(wavBuffer);
    const samples = decoded.samples;
    const frameSize = Math.floor(decoded.sampleRate * 0.04);
    const hopSize = Math.floor(decoded.sampleRate * 0.02);
    const rawTrack: Array<number | null> = [];

    for (let start = 0; start + frameSize <= samples.length; start += hopSize) {
      rawTrack.push(estimateF0(samples.slice(start, start + frameSize), decoded.sampleRate));
    }

    const voiced = rawTrack.filter((x) => x !== null).length;
    const voicedRatio = rawTrack.length ? voiced / rawTrack.length : 0;
    const f0Track = interpolateMissing(rawTrack);
    const syllableCount = Math.max(1, tonePattern.length);
    const perSyllable = Math.max(1, Math.floor(f0Track.length / syllableCount));
    const contours = tonePattern.map((tone, idx) => {
      const start = idx * perSyllable;
      const end = idx === tonePattern.length - 1 ? f0Track.length : (idx + 1) * perSyllable;
      const contour = f0Track.slice(start, end);
      return { tone, ...scoreTone(tone, contour) };
    });

    const toneScore = clamp(contours.reduce((sum, c) => sum + c.score, 0) / Math.max(1, contours.length));
    const fluencyScore = clamp(voicedRatio * 100);
    return { toneScore, fluencyScore, debug: { f0Track, voicedRatio, syllableContours: contours } };
  }
}
