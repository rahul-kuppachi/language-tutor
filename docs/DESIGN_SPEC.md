# Chinese AI Tutor Design Specification

Chinese AI Tutor is a local-first desktop prototype for children ages 5–10 who are beginning to learn Mandarin. Each lesson gives the child a word or short expression to see, hear, and repeat. The app gives immediate practice feedback and saves progress on the device. Pronunciation scores are practice signals whose accuracy depends on speech recognition, recording conditions, and the pitch heuristics described below.

## Lesson experience

- The lesson card shows Hanzi, Pinyin, English meaning, an image, and a learning objective. **Teach me** plays the English introduction followed by the Mandarin target. **Native tone** plays the target through the Mandarin Piper voice.
- **Repeat** requests microphone access and begins recording. **Stop & Check** submits the recording and shows the recognized text, four component scores, an overall score, tutor feedback, and the reward. The app plays the spoken feedback in order.
- An overall score of at least 75 completes the lesson. The server selects the first incomplete lesson in curriculum order and returns the final lesson once all lessons are complete. The renderer refreshes the card after feedback playback and keeps the latest attempt visible until the learner starts another recording or chooses **Refresh lesson**.
- The header shows lesson completion percentage, total points, and reward count. The skill panel polls every 2.5 seconds and shows up to 12 word, tone, and syllable entries.

The [beginner curriculum](../lessons/zh-CN/beginner.json) contains ten ordered Mandarin lessons. Each entry defines the target text, marked and numbered Pinyin, syllables, expected tones, accepted transcripts, artwork, and tutor introduction. The schema also includes quiz data for which the current renderer has no interaction.

## Runtime architecture

```mermaid
flowchart LR
    UI[React renderer in Electron] -->|Loopback HTTP| API[Express API]
    API --> Lessons[Curriculum JSON and flashcards]
    API --> SQLite[(SQLite progress)]
    API --> ASR[Vosk Mandarin recognition]
    API --> Pitch[Pitch and pronunciation scoring]
    API --> Ollama[Ollama with Qwen3]
    API --> Piper[Piper English and Mandarin voices]
```

Electron hosts the React renderer with context isolation enabled and Node integration disabled. In development, Vite serves the renderer on port 5173, and Express binds to `127.0.0.1:3777` by default. The renderer uses HTTP for lesson data, images, microphone uploads, and playback audio. The API owns curriculum ordering, scoring, progression, and persistence. Qwen generates feedback from the result of deterministic scoring.

## Pronunciation attempt

1. The renderer takes the first microphone channel, resamples it to 16 kHz, and encodes it as mono 16-bit PCM WAV. The attempt endpoint accepts `audio/wav` or `application/octet-stream` up to 10 MB.
2. Vosk transcribes the audio. The scoring service compares the transcript to the lesson target and analyzes pitch from the same WAV.
3. The API saves the attempt and skill updates, updates lesson progress, and records the reward. These writes occur before the request to Ollama.
4. Ollama receives the lesson target, transcript, scores, and a rule-based hint. The API returns display text and language-tagged speech parts alongside the scores, transcript, pitch diagnostics, reward, and `advance` or `repeat` action. The renderer uses the refreshed current-lesson endpoint to select the card.
5. For each speech part, the renderer requests a WAV from Piper. Piper writes generated speech to a temporary file, and the API attempts to delete it when its read stream closes.

### Scoring rules

| Component | Weight | Input and rule |
| --- | ---: | --- |
| Word | 35% | Match Hanzi or an accepted transcript by substring, with a Pinyin edit-distance fallback. |
| Syllables | 25% | Compare normalized transcript text to the expected Pinyin syllables using substring hits or edit distance. |
| Tone | 25% | Estimate fundamental frequency with autocorrelation in 40 ms windows at 20 ms intervals. Divide the interpolated track into equal-length segments and compare each segment with the expected contour. |
| Fluency | 15% | Convert the proportion of frames with detected pitch to a percentage. |

Component and weighted total scores are rounded and bounded to 0–100. The tone heuristic checks flat, rising, dipping, or falling contours and uses a fixed score for neutral tone when the segment has enough frames. An empty transcript caps the tone score at 65. Equal-duration segments approximate syllable boundaries, and Hanzi output from Vosk is compared directly with Pinyin in the syllable scorer. Calibration with child and native-speaker recordings is needed before using these scores for assessment.

## API and persistence

| Endpoint | Response or side effect |
| --- | --- |
| `GET /api/health` | Reports API liveness. |
| `GET /api/lessons` | Returns the ordered curriculum. |
| `GET /api/lessons/current` | Returns the selected lesson, lesson progress, and reward totals. |
| `GET /api/progress` | Returns progress, reward totals, and per-skill mastery. |
| `POST /api/pronunciation/attempt` | Scores a WAV for the supplied `lessonId` and persists the learning result. |
| `POST /api/tutor/respond` | Generates tutor feedback for the supplied lesson and scoring context. |
| `GET /api/tts` | Streams synthesized WAV for up to 300 characters. Selects Mandarin for `zh-CN` and English otherwise. |

The API defaults to `local-child`, the profile created at database initialization. SQLite stores data at `data/chinese_tutor.sqlite` with write-ahead logging and foreign keys enabled.

| Table | Stored data |
| --- | --- |
| `child_profile` | Learner identity, nickname, selected language, and level. |
| `lesson_progress` | One row per learner and lesson with best score, attempt count, status, and completion timestamp. |
| `pronunciation_attempts` | Target, transcript or recognition warning, component scores, result, rule-based hint, and timestamp. |
| `skill_mastery` | One row per learner, skill type, and skill key. Later updates weight prior mastery at 70% and the current score at 30%. |
| `rewards` | Points and reward events, including the first completion badge for each lesson. Stars are calculated for the attempt response. |

A score below 75 earns 2 points and no stars. Scores of 75–79 earn 10 points and one star. Scores of 80–89 earn 10 points and two stars. Scores of 90 or higher earn 15 points and three stars.

## Local operation and failure behavior

- Microphone audio stays in memory during normal attempt processing. SQLite retains transcripts and learning records. The default Ollama address is loopback, and a configured remote `OLLAMA_BASE_URL` sends the transcript and scoring context to that host.
- A missing Vosk model returns a warning and continues through scoring with an empty transcript. The word matcher currently treats an empty string as a substring of every accepted transcript, which can award full word credit and allow an attempt with no recognized speech to pass.
- If Ollama returns an error or unusable response, the API uses rule-based feedback. The prompt constrains topic and tone, and the parser filters the response shape and speech languages. The prototype has no independent content moderation or explicit Ollama request timeout.
- A missing Piper voice returns a dependency warning, and the renderer can still show written feedback. The health endpoint checks API liveness only.
- The API permits cross-origin requests and has no authentication. Attempt, mastery, progress, and reward writes are separate operations. A partial failure can leave incomplete records, and resubmitting the same recording creates another attempt.
- `npm run dev` launches the API, Vite, and Electron together. The renderer and Electron startup script assume the default API port even though Express accepts a `PORT` override. The repository provides a renderer build command and currently has no end-to-end desktop packaging script. Model setup and environment variables are documented in the [README](../README.md) and [.env.example](../.env.example).

## Acceptance checks

| Scenario | Expected behavior |
| --- | --- |
| Fresh profile with local models available | The first flashcard loads, and the English introduction and Mandarin target play in order on request. |
| Valid attempt scores 75 or higher | The app displays feedback and a reward, saves the attempt, marks completion, and selects the next incomplete lesson on refresh. |
| Valid attempt scores below 75 | The app displays practice feedback and awards 2 points. An incomplete lesson remains available for another attempt. |
| All lessons complete | Progress displays 100%, and the final lesson remains available. |
| Ollama unavailable or returns unusable content | The attempt returns rule-based feedback with the same scores, progress, and reward. |
| Piper voice model missing | Playback produces a setup warning and written feedback remains available. |
| Application restarted | Saved lesson completion, mastery, and points are restored from SQLite. |
