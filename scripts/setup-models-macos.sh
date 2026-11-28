#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MODELS_DIR="$ROOT_DIR/models"
PIPER_DIR="$ROOT_DIR/piper-voices"
mkdir -p "$MODELS_DIR" "$PIPER_DIR"

echo "==> Installing/downloading open-source local models"
echo "This script downloads:"
echo "  - Vosk Chinese ASR model: Apache-2.0"
echo "  - Piper voice models from rhasspy/piper-voices: MIT model card"
echo "It does not use paid cloud APIs."

if ! command -v python3 >/dev/null 2>&1; then
  echo "python3 is required. Install Python 3 first."
  exit 1
fi

if ! python3 -m pip --version >/dev/null 2>&1; then
  echo "pip is required. Install pip for Python 3 first."
  exit 1
fi

if ! command -v piper >/dev/null 2>&1; then
  echo "==> Installing Piper CLI with pip user install"
  python3 -m pip install --user piper-tts
  export PATH="$HOME/Library/Python/$(python3 - <<'PY'
import sys
print(f'{sys.version_info.major}.{sys.version_info.minor}')
PY
)/bin:$HOME/.local/bin:$PATH"
fi

if [ ! -d "$MODELS_DIR/vosk-model-small-cn-0.22" ]; then
  echo "==> Downloading Vosk Chinese model"
  curl -L "https://alphacephei.com/vosk/models/vosk-model-small-cn-0.22.zip" -o "$MODELS_DIR/vosk-model-small-cn-0.22.zip"
  unzip -q "$MODELS_DIR/vosk-model-small-cn-0.22.zip" -d "$MODELS_DIR"
  rm "$MODELS_DIR/vosk-model-small-cn-0.22.zip"
else
  echo "==> Vosk Chinese model already exists"
fi

if [ ! -f "$PIPER_DIR/zh_CN-huayan-medium.onnx" ]; then
  echo "==> Downloading Piper Chinese voice"
  curl -L "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/zh/zh_CN/huayan/medium/zh_CN-huayan-medium.onnx" -o "$PIPER_DIR/zh_CN-huayan-medium.onnx"
  curl -L "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/zh/zh_CN/huayan/medium/zh_CN-huayan-medium.onnx.json" -o "$PIPER_DIR/zh_CN-huayan-medium.onnx.json"
else
  echo "==> Piper Chinese voice already exists"
fi

if [ ! -f "$PIPER_DIR/en_US-amy-low.onnx" ]; then
  echo "==> Downloading Piper English voice"
  curl -L "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/en/en_US/amy/low/en_US-amy-low.onnx" -o "$PIPER_DIR/en_US-amy-low.onnx"
  curl -L "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/en/en_US/amy/low/en_US-amy-low.onnx.json" -o "$PIPER_DIR/en_US-amy-low.onnx.json"
else
  echo "==> Piper English voice already exists"
fi

echo "==> Done. Next:"
echo "  1. Install Ollama from https://ollama.com if needed"
echo "  2. Run: ollama pull qwen3:4b"
echo "  3. Run: npm install"
echo "  4. Run: npm run dev"
