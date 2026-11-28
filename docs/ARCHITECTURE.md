# Architecture

## Components

```text
Electron/React UI
  -> Local Express API
  -> SQLite
  -> Vosk ASR
  -> Qwen via Ollama
  -> Piper TTS
```

## Main request flow

```text
1. UI loads current lesson from /api/lessons/current
2. UI requests /api/tts for target Hanzi pronunciation
3. UI records a 16kHz mono PCM WAV
4. UI posts WAV to /api/pronunciation/attempt
5. Server runs Vosk transcription
6. Server runs pitch contour scoring
7. Server stores pronunciation_attempts and skill_mastery
8. Server asks Qwen/Ollama for child-friendly feedback
9. Server awards points/stars
10. UI speaks feedback using /api/tts
```

## Why Qwen is not the scorer

Qwen is used for natural language feedback. The deterministic scorer owns pass/fail decisions because a child-learning app should be predictable and auditable.

## Safety boundaries

The tutor prompt instructs Qwen to:

- teach only Mandarin Chinese
- never ask personal questions
- avoid adult/scary/unrelated topics
- keep feedback short and encouraging
- never say “failed” or “wrong”

For a future public app, add a moderation layer and parental controls.
