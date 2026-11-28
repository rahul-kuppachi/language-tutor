import type { Lesson, Scores, TutorResponse } from '../types';

function extractJson(text: string): any | null {
  try { return JSON.parse(text); } catch { /* noop */ }
  const match = text.match(/```(?:json)?\s*([\s\S]*?)```/i) || text.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try { return JSON.parse(match[1] ?? match[0]); } catch { return null; }
}

export class OllamaTutorService {
  private baseUrl = process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434';
  private model = process.env.OLLAMA_MODEL || 'qwen3:4b';

  async feedback(params: { lesson: Lesson; scores: Scores; transcript: string; hint: string }): Promise<TutorResponse> {
    const { lesson, scores, transcript, hint } = params;
    const prompt = `
You are Mei Mei, a kind Mandarin Chinese tutor for a 5-10 year old child.

Return ONLY valid JSON with this exact shape:
{
  "displayText": "short encouraging feedback shown on screen",
  "speakParts": [
    {"language":"en-US", "text":"short English encouragement"},
    {"language":"zh-CN", "text":"Chinese practice word or sentence"}
  ]
}

Rules:
- Keep it short and warm.
- Do not ask personal questions.
- Teach only Mandarin Chinese.
- Never say "wrong" or "failed".
- Use English for guidance and Chinese for practice.
- Include Hanzi and Pinyin in displayText.
- If tone score is low, mention tone shape gently.

Lesson:
Hanzi: ${lesson.word.hanzi}
Pinyin: ${lesson.word.pinyin}
Meaning: ${lesson.word.english}
Expected tones: ${lesson.word.tonePattern.join(',')}
Child transcript: ${transcript || '(no transcript)'}
Scores: ${JSON.stringify(scores)}
Hint to use: ${hint}
`;

    try {
      const res = await fetch(`${this.baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          model: this.model,
          stream: false,
          messages: [
            { role: 'system', content: 'You are a constrained child-safe Mandarin tutor. Output JSON only.' },
            { role: 'user', content: prompt }
          ],
          options: { temperature: 0.3 }
        })
      });
      if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`);
      const body = await res.json() as any;
      const content = body?.message?.content ?? '';
      const parsed = extractJson(content);
      if (parsed?.displayText && Array.isArray(parsed?.speakParts)) {
        return {
          displayText: String(parsed.displayText).slice(0, 500),
          speakParts: parsed.speakParts
            .filter((p: any) => p && (p.language === 'en-US' || p.language === 'zh-CN') && typeof p.text === 'string')
            .slice(0, 3)
        };
      }
      return this.fallback(lesson, scores, hint);
    } catch {
      return this.fallback(lesson, scores, hint);
    }
  }

  private fallback(lesson: Lesson, scores: Scores, hint: string): TutorResponse {
    const praise = scores.passed ? 'Great job!' : 'Nice try!';
    const displayText = `${praise} ${hint} ${lesson.word.hanzi} (${lesson.word.pinyin}) means ${lesson.word.english}.`;
    return {
      displayText,
      speakParts: [
        { language: 'en-US', text: praise },
        { language: 'en-US', text: hint.replace(lesson.word.pinyin, '') },
        { language: 'zh-CN', text: lesson.word.hanzi }
      ]
    };
  }
}
