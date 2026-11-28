import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { v4 as uuidv4 } from 'uuid';
import { piperVoicesDir, tempDir } from '../utils/paths';

export class TtsService {
  private piperBin = process.env.PIPER_BIN || 'piper';

  async synthesize(text: string, language: 'zh-CN' | 'en-US'): Promise<{ wavPath?: string; warning?: string }> {
    fs.mkdirSync(tempDir, { recursive: true });
    const voice = this.voiceFor(language);
    if (!fs.existsSync(voice.model)) {
      return { warning: `Missing Piper voice model: ${voice.model}. Run npm run setup:models or set PIPER_${language === 'zh-CN' ? 'ZH' : 'EN'}_MODEL.` };
    }
    const output = path.join(tempDir, `${uuidv4()}.wav`);
    await this.runPiper(text, voice.model, output);
    return { wavPath: output };
  }

  private voiceFor(language: 'zh-CN' | 'en-US') {
    if (language === 'zh-CN') {
      return { model: process.env.PIPER_ZH_MODEL || path.join(piperVoicesDir, 'zh_CN-huayan-medium.onnx') };
    }
    return { model: process.env.PIPER_EN_MODEL || path.join(piperVoicesDir, 'en_US-amy-low.onnx') };
  }

  private runPiper(text: string, model: string, output: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const child = spawn(this.piperBin, ['--model', model, '--output_file', output], {
        stdio: ['pipe', 'pipe', 'pipe']
      });
      let stderr = '';
      child.stderr.on('data', (d) => { stderr += d.toString(); });
      child.on('error', (err) => reject(new Error(`Could not start Piper. Install piper and ensure it is on PATH. ${err.message}`)));
      child.on('close', (code) => {
        if (code === 0 && fs.existsSync(output)) resolve();
        else reject(new Error(`Piper exited with code ${code}: ${stderr}`));
      });
      child.stdin.write(text);
      child.stdin.end();
    });
  }
}
