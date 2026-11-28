import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import { initDb, db } from './db/database';
import { assetsDir, tempDir } from './utils/paths';
import { LessonService } from './services/LessonService';
import { AsrService } from './services/AsrService';
import { PitchService } from './services/PitchService';
import { PronunciationService } from './services/PronunciationService';
import { OllamaTutorService } from './services/OllamaTutorService';
import { RewardService } from './services/RewardService';
import { TtsService } from './services/TtsService';

initDb();
fs.mkdirSync(tempDir, { recursive: true });

const lessons = new LessonService();
lessons.load();
const asr = new AsrService();
const pitch = new PitchService();
const pronunciation = new PronunciationService(asr, pitch);
const tutor = new OllamaTutorService();
const rewards = new RewardService();
const tts = new TtsService();

const app = express();
app.use(cors({ origin: true }));
app.use(express.json({ limit: '2mb' }));
app.use('/assets', express.static(assetsDir));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'chinese-ai-tutor-local', time: new Date().toISOString() });
});

app.get('/api/lessons', (_req, res) => res.json({ lessons: lessons.list() }));

app.get('/api/lessons/current', (req, res) => {
  const childId = String(req.query.childId || 'local-child');
  res.json({ lesson: lessons.currentLesson(childId), progress: lessons.progress(childId), rewards: rewards.summary(childId) });
});

app.get('/api/progress', (req, res) => {
  const childId = String(req.query.childId || 'local-child');
  const skillRows = db.prepare('SELECT skill_type, skill_key, mastery_score, attempts, last_practiced_at FROM skill_mastery WHERE child_id = ? ORDER BY skill_type, skill_key')
    .all(childId);
  res.json({ progress: lessons.progress(childId), rewards: rewards.summary(childId), skills: skillRows });
});

app.post('/api/pronunciation/attempt', express.raw({ type: ['audio/wav', 'application/octet-stream'], limit: '10mb' }), async (req, res) => {
  try {
    const childId = String(req.query.childId || 'local-child');
    const lessonId = String(req.query.lessonId || '');
    const lesson = lessons.getById(lessonId);
    const wavBuffer = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body);
    if (!wavBuffer.length) return res.status(400).json({ error: 'Missing WAV audio body' });

    const result = await pronunciation.scoreAttempt({ childId, lesson, wavBuffer });
    lessons.markAttempt(childId, lesson.id, result.scores.passed, result.scores.totalScore);
    const reward = rewards.award(childId, lesson.id, result.scores.totalScore, result.scores.passed);
    const tutorResponse = await tutor.feedback({ lesson, scores: result.scores, transcript: result.transcript, hint: result.childFriendlyHint });

    res.json({
      attemptId: result.attemptId,
      transcript: result.transcript,
      scores: result.scores,
      toneDebug: result.toneDebug,
      issue: result.issue,
      childFriendlyHint: result.childFriendlyHint,
      tutor: tutorResponse,
      reward,
      nextAction: result.scores.passed ? 'advance' : 'repeat',
      warning: result.asrWarning
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message ?? String(err) });
  }
});

app.post('/api/tutor/respond', async (req, res) => {
  try {
    const lesson = lessons.getById(String(req.body.lessonId));
    const response = await tutor.feedback({
      lesson,
      transcript: String(req.body.transcript || ''),
      hint: String(req.body.hint || `Practice ${lesson.word.pinyin}.`),
      scores: req.body.scores || { wordScore: 0, syllableScore: 0, toneScore: 0, fluencyScore: 0, totalScore: 0, passed: false }
    });
    res.json(response);
  } catch (err: any) {
    res.status(500).json({ error: err?.message ?? String(err) });
  }
});

app.get('/api/tts', async (req, res) => {
  try {
    const text = String(req.query.text || '').slice(0, 300);
    const language = req.query.language === 'zh-CN' ? 'zh-CN' : 'en-US';
    if (!text) return res.status(400).json({ error: 'Missing text' });
    const result = await tts.synthesize(text, language);
    if (result.warning || !result.wavPath) return res.status(424).json({ warning: result.warning });
    res.setHeader('content-type', 'audio/wav');
    const stream = fs.createReadStream(result.wavPath);
    stream.on('close', () => fs.promises.unlink(result.wavPath!).catch(() => undefined));
    stream.pipe(res);
  } catch (err: any) {
    res.status(500).json({ error: err?.message ?? String(err) });
  }
});

const port = Number(process.env.PORT || 3777);
app.listen(port, '127.0.0.1', () => {
  console.log(`Chinese AI Tutor API running on http://127.0.0.1:${port}`);
});
