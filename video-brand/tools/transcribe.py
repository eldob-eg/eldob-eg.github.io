# تفريغ صوت فيديو بـ Whisper (للفيديوهات اللي مفيهاش ترجمة مكتوبة)
# التشغيل: HF_HUB_DISABLE_XET=1 python transcribe.py audio16k.wav large-v3 <مجلد الموديلات> out.json
# الصوت: ffmpeg -i source.mp4 -vn -ac 1 -ar 16000 audio16k.wav   (محتاج: pip install faster-whisper)
import sys,json
from faster_whisper import WhisperModel
m=WhisperModel(sys.argv[2],device="cpu",compute_type="int8",download_root=sys.argv[3])
import wave,numpy as np
w=wave.open(sys.argv[1]);a=np.frombuffer(w.readframes(w.getnframes()),dtype=np.int16).astype(np.float32)/32768
segs,info=m.transcribe(a,language="ar",word_timestamps=True,vad_filter=False,beam_size=5,condition_on_previous_text=False)
out=[]
for s in segs:
    print(f"[{s.start:6.2f}-{s.end:6.2f}] {s.text}",flush=True)
    out.append({"start":s.start,"end":s.end,"text":s.text,"words":[{"w":w.word,"s":round(w.start,2),"e":round(w.end,2)} for w in s.words]})
json.dump(out,open(sys.argv[4],"w",encoding="utf-8"),ensure_ascii=False,indent=1)
