# Third-party notices

This project is intended to use only free/open-source components. Verify the license files from upstream before redistribution.

## Runtime/model components

| Component | Purpose | License noted upstream | Bundled? |
|---|---|---:|---:|
| Qwen3 open-weight model | Local tutor LLM | Apache-2.0 | No; pulled by Ollama |
| Ollama | Local model runtime | MIT | No; installed separately |
| Vosk API | Offline speech recognition | Apache-2.0 | NPM dependency |
| vosk-model-small-cn-0.22 | Chinese ASR model | Apache-2.0 | Download script only |
| Piper | Offline text-to-speech | MIT for rhasspy/piper; newer forks may be GPL-3.0 | No; installed separately |
| rhasspy/piper-voices | TTS voice models | MIT model card | Download script only |

## App dependencies

| Component | Purpose | Common license |
|---|---|---:|
| Electron | Desktop shell | MIT |
| React / React DOM | UI | MIT |
| Vite / @vitejs/plugin-react | UI development/build | MIT |
| Express | Local API server | MIT |
| dotenv | Local environment configuration | BSD-2-Clause |
| better-sqlite3 | Local SQLite storage | MIT |
| TypeScript | Type checking | Apache-2.0 |
| tsx | TypeScript runner | MIT |
| uuid | ID generation | MIT |
| concurrently / wait-on | Development orchestration | MIT |

## Important redistribution note

The repository does not bundle external model weights. The setup script downloads models into local folders. If you later redistribute a packaged app that includes these model files, include each model's original license and attribution files with the distribution.
