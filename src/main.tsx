import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { getCurrentLesson, getProgress, playSpeakParts, playTts, submitPronunciation } from './lib/api';
import { WavRecorder } from './lib/wavRecorder';
import type { Lesson, PronunciationAttemptResponse } from '../server/src/types';
import './styles.css';

function App() {
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [progress, setProgress] = useState<any>(null);
  const [rewardSummary, setRewardSummary] = useState<any>(null);
  const [attempt, setAttempt] = useState<(PronunciationAttemptResponse & { warning?: string }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [status, setStatus] = useState('Loading lesson...');
  const [warnings, setWarnings] = useState<string[]>([]);
  const recorderRef = useRef<WavRecorder | null>(null);

  async function refresh() {
    const current = await getCurrentLesson();
    setLesson(current.lesson);
    setProgress(current.progress);
    setRewardSummary(current.rewards);
  }

  useEffect(() => {
    refresh().then(() => setStatus('Ready')).catch((err) => setStatus(err.message));
  }, []);

  const masteryText = useMemo(() => {
    if (!progress) return '0%';
    return `${progress.progressPercent}%`;
  }, [progress]);

  async function playTarget() {
    if (!lesson) return;
    setBusy(true);
    setStatus(`Playing: ${lesson.word.hanzi}`);
    const result = await playTts(lesson.word.hanzi, 'zh-CN');
    if (!result.ok && result.warning) setWarnings((prev) => [...prev, result.warning!]);
    setBusy(false);
    setStatus('Now repeat it and press Stop when done.');
  }

  async function playIntro() {
    if (!lesson) return;
    setBusy(true);
    const parts = [
      { language: 'en-US' as const, text: lesson.tutorIntro },
      { language: 'zh-CN' as const, text: lesson.word.hanzi }
    ];
    const ws = await playSpeakParts(parts);
    if (ws.length) setWarnings((prev) => [...prev, ...ws]);
    setBusy(false);
  }

  async function startRecording() {
    setWarnings([]);
    setAttempt(null);
    recorderRef.current = new WavRecorder();
    await recorderRef.current.start();
    setRecording(true);
    setStatus('Listening... say the word clearly.');
  }

  async function stopRecording() {
    if (!lesson || !recorderRef.current) return;
    setRecording(false);
    setBusy(true);
    setStatus('Checking pronunciation...');
    try {
      const wav = await recorderRef.current.stop();
      const result = await submitPronunciation(lesson.id, wav);
      setAttempt(result);
      if (result.warning) setWarnings((prev) => [...prev, result.warning!]);
      setStatus(result.scores.passed ? 'Passed! Great work.' : 'Good try. Practice one more time.');
      const ws = await playSpeakParts(result.tutor.speakParts);
      if (ws.length) setWarnings((prev) => [...prev, ...ws]);
      await refresh();
    } catch (err: any) {
      setStatus(err.message || String(err));
    } finally {
      setBusy(false);
    }
  }

  async function nextLesson() {
    setAttempt(null);
    await refresh();
    setStatus('Next lesson ready.');
  }

  if (!lesson) {
    return <div className="app"><div className="loading">{status}</div></div>;
  }

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <div className="eyebrow">Local Chinese AI Tutor</div>
          <h1>你好, Learner!</h1>
        </div>
        <div className="stats">
          <div><strong>{masteryText}</strong><span>progress</span></div>
          <div><strong>{rewardSummary?.points ?? 0}</strong><span>points</span></div>
          <div><strong>{rewardSummary?.rewards ?? 0}</strong><span>rewards</span></div>
        </div>
      </header>

      <main className="grid">
        <section className="card lesson-card">
          <div className="lesson-meta">Lesson {lesson.order} · Level {lesson.level}</div>
          <h2>{lesson.title}</h2>
          <p className="objective">{lesson.objective}</p>

          <div className="visual-word">
            <img src={`http://127.0.0.1:3777/assets/${lesson.word.imagePath}`} alt={lesson.word.english} />
            <div className="word-block">
              <div className="hanzi">{lesson.word.hanzi}</div>
              <div className="pinyin">{lesson.word.pinyin}</div>
              <div className="english">{lesson.word.english}</div>
            </div>
          </div>

          <div className="actions">
            <button onClick={playIntro} disabled={busy || recording}>▶ Teach me</button>
            <button onClick={playTarget} disabled={busy || recording}>🔊 Native tone</button>
            {!recording ? (
              <button className="primary" onClick={startRecording} disabled={busy}>🎙 Repeat</button>
            ) : (
              <button className="danger" onClick={stopRecording}>■ Stop & Check</button>
            )}
          </div>
          <div className="status">{status}</div>
        </section>

        <section className="card feedback-card">
          <h2>Pronunciation Check</h2>
          {!attempt ? (
            <div className="empty">
              Press <strong>Native tone</strong>, then <strong>Repeat</strong>. The app will check word, syllables, tone shape, and fluency.
            </div>
          ) : (
            <div>
              <div className="tutor-bubble">{attempt.tutor.displayText}</div>
              <div className="transcript">Heard: <strong>{attempt.transcript || '(not clear)'}</strong></div>
              <ScoreGrid scores={attempt.scores} />
              <div className="reward">
                {'⭐'.repeat(attempt.reward.stars)} +{attempt.reward.points} points {attempt.reward.badge ? `· ${attempt.reward.badge}` : ''}
              </div>
              <div className="actions small">
                <button onClick={playTarget} disabled={busy || recording}>Hear again</button>
                <button onClick={nextLesson} disabled={busy || recording}>Refresh lesson</button>
              </div>
            </div>
          )}
          {warnings.length > 0 && (
            <div className="warnings">
              <strong>Setup warnings:</strong>
              {warnings.slice(-3).map((w, i) => <div key={i}>{w}</div>)}
            </div>
          )}
        </section>

        <ProgressPanel />
      </main>
    </div>
  );
}

function ScoreGrid({ scores }: { scores: PronunciationAttemptResponse['scores'] }) {
  const items = [
    ['Word', scores.wordScore],
    ['Syllables', scores.syllableScore],
    ['Tone', scores.toneScore],
    ['Fluency', scores.fluencyScore],
    ['Total', scores.totalScore]
  ] as const;
  return (
    <div className="score-grid">
      {items.map(([label, score]) => (
        <div className="score" key={label}>
          <div className="score-label">{label}</div>
          <div className="score-value">{score}</div>
          <div className="bar"><span style={{ width: `${score}%` }} /></div>
        </div>
      ))}
    </div>
  );
}

function ProgressPanel() {
  const [data, setData] = useState<any>(null);
  useEffect(() => {
    const id = window.setInterval(() => getProgress().then(setData).catch(() => undefined), 2500);
    getProgress().then(setData).catch(() => undefined);
    return () => window.clearInterval(id);
  }, []);

  return (
    <section className="card progress-card">
      <h2>Skill Mastery</h2>
      {!data?.skills?.length ? <p className="empty">No attempts yet.</p> : (
        <div className="skill-list">
          {data.skills.slice(0, 12).map((s: any) => (
            <div className="skill" key={`${s.skill_type}:${s.skill_key}`}>
              <div><strong>{s.skill_type}</strong> · {s.skill_key}</div>
              <div>{s.mastery_score}% · {s.attempts} tries</div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
