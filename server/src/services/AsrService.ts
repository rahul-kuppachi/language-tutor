import fs from 'node:fs';
import path from 'node:path';
import { decodePcm16Wav } from '../utils/wav';
import { modelsDir } from '../utils/paths';

export class AsrService {
  private model: any | null = null;
  private loadError: string | null = null;
  private modelPath: string;

  constructor() {
    this.modelPath = process.env.VOSK_MODEL_PATH || path.join(modelsDir, 'vosk-model-small-cn-0.22');
  }

  private async ensureModel(): Promise<void> {
    if (this.model || this.loadError) return;
    try {
      if (!fs.existsSync(this.modelPath)) {
        this.loadError = `Vosk model not found at ${this.modelPath}. Run npm run setup:models.`;
        return;
      }
      const vosk = await import('vosk');
      vosk.setLogLevel(-1);
      this.model = new vosk.Model(this.modelPath);
    } catch (err: any) {
      this.loadError = `Failed to load Vosk: ${err?.message ?? String(err)}`;
    }
  }

  async transcribeWav(wavBuffer: Buffer): Promise<{ transcript: string; raw: unknown; warning?: string }> {
    await this.ensureModel();
    if (!this.model) {
      return { transcript: '', raw: {}, warning: this.loadError ?? 'Vosk unavailable' };
    }

    const decoded = decodePcm16Wav(wavBuffer);
    if (decoded.sampleRate !== 16000) {
      return {
        transcript: '',
        raw: {},
        warning: `Expected 16kHz WAV from recorder, got ${decoded.sampleRate}. The UI recorder should downsample to 16kHz.`
      };
    }

    const vosk = await import('vosk');
    const rec = new vosk.Recognizer({ model: this.model, sampleRate: decoded.sampleRate });
    rec.acceptWaveform(decoded.pcm16);
    const result = rec.finalResult();
    rec.free();
    return { transcript: (result as any).text ?? '', raw: result };
  }
}
