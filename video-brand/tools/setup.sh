#!/usr/bin/env bash
# تجهيز أدوات «يقين» في جلسة جديدة: بيئة بايثون فيها faster-whisper.
# التشغيل: bash video-brand/tools/setup.sh [فولدر الأدوات]   (الافتراضي: ~/yaqeen-tools)
# الموديل (large-v3، حوالي 3 جيجا) بيتنزّل من huggingface.co أول مرة تشغّل transcribe.py.
set -e
DIR="${1:-$HOME/yaqeen-tools}"
mkdir -p "$DIR/models"
[ -x "$DIR/venv/bin/python" ] || python3 -m venv "$DIR/venv"
"$DIR/venv/bin/pip" install -q faster-whisper numpy
echo "جاهز: $DIR/venv/bin/python  والموديلات في $DIR/models"
