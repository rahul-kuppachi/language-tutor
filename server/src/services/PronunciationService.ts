import { v4 as uuidv4 } from 'uuid';
import type { Lesson, Scores } from '../types';
import { clamp, containsChinese, levenshtein, normalizeForMatch } from '../utils/text';
import { db } from '../db/database';
import { AsrService } from './AsrService';
import { PitchService } from './PitchService';

export class PronunciationService {
  constructor(private asr: AsrService, private pitch: PitchService) {}

  async scoreAttempt(params: { childId: string; lesson: Lesson; wavBuffer: Buffer }) {
    const { childId, lesson, wavBuffer } = params;
    const asr = await this.asr.transcribeWav(wavBuffer);
    const transcript = asr.transcript;

    const expected = lesson.word;
    const normalizedTranscript = normalizeForMatch(transcript);
    const accepted = expected.acceptedTranscripts.map(normalizeForMatch);
    const expectedPinyin = normalizeForMatch(expected.pinyin);
    const expectedNumbered = normalizeForMatch(expected.pinyinNumbered.replace(/[1-5]/g, ''));

    let wordScore = 0;
    if (transcript.includes(expected.hanzi) || containsChinese(transcript) && normalizeForMatch(transcript).includes(normalizeForMatch(expected.hanzi))) {
      wordScore = 100;
    } else if (accepted.some((a) => normalizedTranscript.includes(a) || a.includes(normalizedTranscript))) {
      wordScore = 100;
    } else if (normalizedTranscript.length > 0) {
      const target = expectedPinyin || expectedNumbered;
      const dist = levenshtein(normalizedTranscript, target);
      wordScore = clamp(100 - (dist / Math.max(1, target.length)) * 100);
    } else if (asr.warning) {
      wordScore = 50;
    }

    const syllableScore = this.scoreSyllables(normalizedTranscript, expected.syllables);
    const pitchScore = this.pitch.scoreTonePattern(wavBuffer, expected.tonePattern);
    const toneScore = transcript ? pitchScore.toneScore : Math.min(65, pitchScore.toneScore);
    const fluencyScore = pitchScore.fluencyScore;
    const totalScore = clamp(wordScore * 0.35 + syllableScore * 0.25 + toneScore * 0.25 + fluencyScore * 0.15);
    const passed = totalScore >= 75;

    const issue = this.issue(wordScore, syllableScore, toneScore, fluencyScore);
    const childFriendlyHint = this.hint(issue, expected.pinyin);
    const attemptId = uuidv4();

    db.prepare(`
      INSERT INTO pronunciation_attempts(
        id, child_id, lesson_id, word_id, expected_hanzi, expected_pinyin, transcript,
        word_score, syllable_score, tone_score, fluency_score, total_score, passed, feedback, attempted_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      attemptId,
      childId,
      lesson.id,
      expected.id,
      expected.hanzi,
      expected.pinyin,
      transcript || asr.warning || '',
      wordScore,
      syllableScore,
      toneScore,
      fluencyScore,
      totalScore,
      passed ? 1 : 0,
      childFriendlyHint,
      new Date().toISOString()
    );

    this.updateSkill(childId, 'word', expected.hanzi, totalScore);
    expected.tonePattern.forEach((tone) => this.updateSkill(childId, 'tone', String(tone), toneScore));
    expected.syllables.forEach((s) => this.updateSkill(childId, 'syllable', s, syllableScore));

    const scores: Scores = { wordScore, syllableScore, toneScore, fluencyScore, totalScore, passed };
    return { attemptId, transcript, scores, toneDebug: pitchScore.debug, issue, childFriendlyHint, asrWarning: asr.warning };
  }

  private scoreSyllables(normalizedTranscript: string, expectedSyllables: string[]): number {
    if (!normalizedTranscript) return 50;
    const target = expectedSyllables.map(normalizeForMatch).join('');
    if (normalizedTranscript.includes(target)) return 100;

    let hits = 0;
    for (const syllable of expectedSyllables.map(normalizeForMatch)) {
      if (normalizedTranscript.includes(syllable)) hits++;
    }
    const hitScore = (hits / expectedSyllables.length) * 100;
    const dist = levenshtein(normalizedTranscript, target);
    const editScore = clamp(100 - (dist / Math.max(1, target.length)) * 100);
    return clamp(Math.max(hitScore, editScore));
  }

  private issue(wordScore: number, syllableScore: number, toneScore: number, fluencyScore: number): string {
    if (wordScore < 65) return 'word_not_clear';
    if (syllableScore < 70) return 'syllables_need_practice';
    if (toneScore < 72) return 'tone_shape_needs_practice';
    if (fluencyScore < 65) return 'speak_a_little_louder';
    return 'good_attempt';
  }

  private hint(issue: string, pinyin: string): string {
    switch (issue) {
      case 'word_not_clear':
        return `Let’s try the word again slowly: ${pinyin}.`;
      case 'syllables_need_practice':
        return `Say each small sound one by one, then put them together: ${pinyin}.`;
      case 'tone_shape_needs_practice':
        return `Make the tone shape stronger. For third tone, go down then up like a little slide: ${pinyin}.`;
      case 'speak_a_little_louder':
        return 'Great try. Speak a little louder and closer to the microphone.';
      default:
        return `Great job. You said ${pinyin} clearly.`;
    }
  }

  private updateSkill(childId: string, skillType: string, skillKey: string, score: number) {
    const now = new Date().toISOString();
    const id = `${childId}:${skillType}:${skillKey}`;
    db.prepare(`
      INSERT INTO skill_mastery(id, child_id, skill_type, skill_key, mastery_score, attempts, last_practiced_at)
      VALUES (?, ?, ?, ?, ?, 1, ?)
      ON CONFLICT(child_id, skill_type, skill_key) DO UPDATE SET
        mastery_score = CAST((skill_mastery.mastery_score * 0.7) + (excluded.mastery_score * 0.3) AS INTEGER),
        attempts = attempts + 1,
        last_practiced_at = excluded.last_practiced_at
    `).run(id, childId, skillType, skillKey, score, now);
  }
}
