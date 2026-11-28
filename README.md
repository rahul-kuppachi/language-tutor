# Chinese AI Tutor Local

A local-first desktop prototype for teaching Mandarin Chinese to a child with voice practice, pronunciation scoring, AI tutor feedback, progress tracking, and rewards.

No paid APIs are used. The app is designed around free/open-source components:

- **Qwen3 via Ollama** for the child-safe tutor brain
- **Vosk** for offline speech-to-text
- **Piper** for offline text-to-speech
- **SQLite** for local progress tracking
- **Electron + React** for the desktop UI

> This is an educational prototype, not a certified language assessment tool. Tone scoring is intentionally simple and should be improved with real native-speaker calibration before relying on it heavily.

## Features

- Beginner Chinese lesson flow
- Hanzi + Pinyin + English meaning
- Kid-friendly image flashcards
- Native-tone playback through Piper
- Microphone recording in the desktop app
- Offline ASR through Vosk Chinese model
- Pronunciation scoring:
  - word correctness
  - syllable correctness
  - rough tone contour
  - fluency / voiced-ratio
- Qwen tutor feedback through local Ollama
- SQLite lesson progress, skill mastery, rewards, and attempts
- Local-only design; no cloud API key required

## Requirements

- macOS or Linux-like shell
- Node.js 20+
- Python 3 + pip
- Ollama installed locally
- Microphone permission for Electron

## Quick start

```bash
npm install
npm run setup:models
ollama pull qwen3:4b
npm run dev
```

The app opens as an Electron desktop app. The local API runs on:

```text
http://127.0.0.1:3777
```

The UI runs during development on:

```text
http://127.0.0.1:5173
```

## Open-source model setup

Run:

```bash
npm run setup:models
```

This downloads:

- `models/vosk-model-small-cn-0.22`
- `piper-voices/zh_CN-huayan-medium.onnx`
- `piper-voices/en_US-amy-low.onnx`

The models are not checked into this repo.

## Start Qwen locally

Install Ollama from its official site, then run:

```bash
ollama pull qwen3:4b
ollama run qwen3:4b
```

The app talks to Ollama at:

```text
http://127.0.0.1:11434
```

Override with:

```bash
export OLLAMA_BASE_URL=http://127.0.0.1:11434
export OLLAMA_MODEL=qwen3:4b
```

## How the lesson flow works

```text
Show lesson card
  -> Play English intro
  -> Play Chinese target pronunciation
  -> Child records voice
  -> Vosk transcribes audio
  -> App scores word/syllables/tone/fluency
  -> Qwen creates kid-friendly feedback
  -> Piper speaks feedback
  -> SQLite stores progress
  -> App awards stars/points
```

## Folder structure

```text
chinese-ai-tutor/
  assets/images/              kid-friendly SVG flashcards
  electron/main.cjs           Electron window entrypoint
  lessons/zh-CN/beginner.json beginner curriculum
  models/                     downloaded Vosk model, ignored by git
  piper-voices/               downloaded Piper voices, ignored by git
  scripts/setup-models-macos.sh
  server/src/                 local API, ASR, TTS, scoring, DB
  src/                        React UI
  data/                       SQLite DB, ignored by git
```

## Data storage

The app stores progress locally in:

```text
data/chinese_tutor.sqlite
```

Tables:

- `child_profile`
- `lesson_progress`
- `pronunciation_attempts`
- `skill_mastery`
- `rewards`

## Pronunciation scoring details

The current v1 scoring formula is:

```text
total_score =
  35% word correctness
  25% syllable correctness
  25% tone contour
  15% fluency
```

Tone scoring uses a simple pitch contour estimator over the child audio. It can identify rough shapes:

- Tone 1: flat
- Tone 2: rising
- Tone 3: dip / down-up
- Tone 4: falling
- Neutral tone: relaxed scoring

This is good enough for practice feedback, but not yet a professional pronunciation judge.

## Privacy

This prototype is local-first:

- no OpenAI API key
- no cloud backend
- no user account
- no analytics
- recordings are processed locally and not persisted by default
- progress is stored only in local SQLite

## GitHub push

```bash
git init
git add .
git commit -m "Initial local Chinese AI tutor"
git branch -M main
git remote add origin git@github.com:<your-github-username>/chinese-ai-tutor.git
git push -u origin main
```

## Troubleshooting

### Piper missing

If the app says Piper is missing:

```bash
python3 -m pip install --user piper-tts
```

Then make sure your pip user bin directory is on `PATH`.

### Vosk model missing

Run:

```bash
npm run setup:models
```

Or set:

```bash
export VOSK_MODEL_PATH=/absolute/path/to/vosk-model-small-cn-0.22
```

### Qwen feedback is generic

Make sure Ollama is running and the model exists:

```bash
ollama pull qwen3:4b
ollama run qwen3:4b
```

If Ollama is unavailable, the app falls back to rule-based feedback.

## License

This project code is Apache-2.0. Third-party dependencies and models retain their own licenses. See `THIRD_PARTY_NOTICES.md`.
