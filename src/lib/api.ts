import type { Lesson, PronunciationAttemptResponse } from '../../server/src/types';

const API = 'http://127.0.0.1:3777/api';

export async function getCurrentLesson() {
  const res = await fetch(`${API}/lessons/current?childId=local-child`);
  if (!res.ok) throw new Error(`Failed to load lesson: ${res.status}`);
  return await res.json() as { lesson: Lesson; progress: any; rewards: any };
}

export async function getProgress() {
  const res = await fetch(`${API}/progress?childId=local-child`);
  if (!res.ok) throw new Error(`Failed to load progress: ${res.status}`);
  return await res.json();
}

export async function submitPronunciation(lessonId: string, wav: Blob): Promise<PronunciationAttemptResponse & { warning?: string }> {
  const res = await fetch(`${API}/pronunciation/attempt?childId=local-child&lessonId=${encodeURIComponent(lessonId)}`, {
    method: 'POST',
    headers: { 'content-type': 'audio/wav' },
    body: wav
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Pronunciation attempt failed: ${res.status}`);
  }
  return await res.json();
}

export async function playTts(text: string, language: 'en-US' | 'zh-CN'): Promise<{ ok: boolean; warning?: string }> {
  const res = await fetch(`${API}/tts?language=${encodeURIComponent(language)}&text=${encodeURIComponent(text)}`);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    return { ok: false, warning: body.warning || body.error || `TTS failed ${res.status}` };
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  await new Promise<void>((resolve, reject) => {
    const audio = new Audio(url);
    audio.onended = () => resolve();
    audio.onerror = () => reject(new Error('Audio playback failed'));
    audio.play().catch(reject);
  }).finally(() => URL.revokeObjectURL(url));
  return { ok: true };
}

export async function playSpeakParts(parts: Array<{ language: 'en-US' | 'zh-CN'; text: string }>) {
  const warnings: string[] = [];
  for (const part of parts) {
    const result = await playTts(part.text, part.language);
    if (!result.ok && result.warning) warnings.push(result.warning);
  }
  return warnings;
}
