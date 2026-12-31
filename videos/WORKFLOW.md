# طريقة شغل فيديوهات «يقين»

الملف ده لأي جلسة Claude جديدة: اقراه كله قبل ما تبدأ. الرد على صاحب القناة دايمًا **بالعامية المصرية**، وبكلام بسيط.

## المطلوب
صاحب القناة بيبعت مقطع لشيخ، وإحنا بنعمل منه فيديو رأسي متحرك (1080×1920، 30 فريم) لتيك توك وReels وShorts:
- **صوت الشيخ الأصلي** زي ما هو، من غير موسيقى ومن غير صوت متولّد.
- **الاسم الثابت فوق:** القنديل + «يَقين» + «إسلام الفرماوي». وفي الآخر شاشة الختام `video-brand/export/endcard-<theme>.mp4`.
- **فكرة بصرية جديدة لكل فيديو** من عندك، مش تكرار للي فات. بُص على الجدول في `reference-videos/IDEAS.md` الأول.
- **اللون** بيتغير حسب الموضوع: `navy` أو `teal` أو `olive` أو `plum` (القيم في `video-brand/brand.html`).
- **الستايل المطلوب:** خليط من الرسم المسطّح (ناس بجلاليب، أماكن) وخطوط النور الدهبي، و**حركة قوية** تشد العين: كلمات بتخبط، رجّة كاميرا، نقلات سريعة. التفاصيل في `reference-videos/STYLE-GUIDE.md`.

## قواعد ثابتة
- **ماتكتبش اسم الشيخ** ولا «بصوت فلان» على الفيديو.
- ماتكتبش على الشاشة كلام الشيخ ما قالوش. وأي كلمة مش متأكد منها، قول لصاحب القناة عليها.
- الآيات بنصها من المصحف مع اسم السورة ورقم الآية، والأحاديث بمصدرها. ولو مش متأكد من المصدر، قوله يراجعه.
- مفيش رسم لأنبياء ولا صحابة ولا لله سبحانه. ومفيش مشاهد عنيفة ولا تفاصيل معاصي.
- **الريبو عام:** ماترفعش أبدًا الفيديو الأصلي ولا الفيديو النهائي. الاتنين في `work/`، وده في `.gitignore`. اللي بيترفع: `scene.html` و`render.js` و`README.md`.

## الأدوات (مرة واحدة في كل جلسة)
```bash
bash video-brand/tools/setup.sh ~/yaqeen-tools     # faster-whisper
```
الموديل بيتنزّل من huggingface.co أول مرة. لو الشبكة رفضت، لازم الدومينات دي تتفتح في إعدادات البيئة: `huggingface.co`، `cas-bridge.xethub.hf.co`، `cas-server.xethub.hf.co`، `transfer.xethub.hf.co`، `us.aws.cdn.hf.co`، `cdn-lfs.huggingface.co`، `cdn-lfs.hf.co`، `cdn-lfs-us-1.hf.co`.

## الخطوات لكل فيديو (NN = رقم الفيديو)
1. **انسخ الفيديو وشوفه**
   ```bash
   mkdir -p work/vNN && cp "<الفيديو المرفوع>" work/vNN/source.mp4
   ffprobe -v error -show_entries format=duration:stream=codec_type,width,height -of compact work/vNN/source.mp4
   ffmpeg -v error -y -i work/vNN/source.mp4 -vf "fps=1/2,scale=240:-1,tile=6x6" -frames:v 1 <scratch>/sheet.jpg
   ```
2. **فرّغ الصوت بتوقيت كل كلمة**
   ```bash
   ffmpeg -v error -y -i work/vNN/source.mp4 -vn -ac 1 -ar 16000 work/vNN/audio16k.wav
   HF_HUB_DISABLE_XET=1 ~/yaqeen-tools/venv/bin/python -I video-brand/tools/transcribe.py work/vNN/audio16k.wav large-v3 ~/yaqeen-tools/models work/vNN/transcript.json
   ```
   Whisper بيغلط: ساعات بيقلب المصري فصحى، وبيغلط في ألفاظ الآيات. لو الفيديو الأصلي عليه ترجمة مكتوبة، اعمل contact sheet لمنطقة الترجمة (crop + fps=2 + drawtext بالوقت) وصلّح الكلام منها، وسيب التوقيت من Whisper.
3. **اكتب `videos/NN-name/scene.html`.** ابدأ من أحدث فيديو (زي `15-sabiqu` أو `16-ma-te3ayyarsh`) كقالب، وغيّر المشاهد والألوان. الأجزاء الثابتة فيه:
   - `render(t)` محسوبة من الوقت بس (من غير random وقت التشغيل)، و`window.renderAt` و`window.ready`.
   - `CAPS`: الكلام سطر سطر، ولكل كلمة وقتها. العلامة 1 = دهبي، 2 = أحمر. مكان الكلام فوق، `top:285px`.
   - `CARDS`: كارت الآية أو الحديث، وكل كلمة بتنوّر مع الصوت.
   - `SC`: المشاهد وتوقيتها. `HITS`: أوقات الرجّة والوميض، على الكلمات المهمة.
   - `DUR`: قبل نهاية الصوت بحاجة بسيطة.
   - ماتستخدمش إيموجي جوه الـ SVG، لأن مفيش خط إيموجي وبيطلع مربعات.
4. **راجع قبل الريندر:** اطلع الـ `<script>` في ملف، واعمله `node --check`، وبعدين:
   ```bash
   node video-brand/tools/peek.js $PWD/videos/NN-name/scene.html <scratch>/pk 2.5 7 12 20 ...
   ```
   اجمع الصور في sheet واحدة وبُص عليها: كلام فوق بعضه، حاجة برّه الكادر، أسماء مقلوبة الترتيب (العربي من اليمين).
5. **اعمل `render.js`** من فيديو 02، وغيّر المدة وشاشة الختام:
   ```bash
   sed -e 's/DUR = 51.3/DUR = XX.X/' -e 's/endcard-olive.mp4/endcard-THEME.mp4/' -e 's/(ثيم زيتوني)/(ثيم ...)/' \
       -e 's/afade=t=out:st=${DUR - 0.6}:d=0.6/afade=t=out:st=${DUR - 0.2}:d=0.2/' \
       videos/02-al-istiedad/render.js > videos/NN-name/render.js
   node videos/NN-name/render.js work/vNN/source.mp4 $PWD/work/vNN/yaqeen-NN-name.mp4
   ```
   دقيقة فيديو بتاخد كام دقيقة ريندر، فزوّد الـ timeout.
6. **اكتب `videos/NN-name/README.md`** (الصوت، الثيم، المشاهد)، وزوّد سطر في جدول `reference-videos/IDEAS.md`، واعمل commit وpush (من غير mp4).
7. **ابعت الفيديو** لصاحب القناة بـ SendUserFile، ومعاه ملخص بالعامية: المشاهد، والكلمات اللي صلّحتها، واللي محتاج يتأكد منه.

لو طلب عنوان أو كابشن: اكتبه جاهز للنسخ، ومعاه `#يقين` وهاشتاجات الموضوع.

## الطريقة الأسرع (من الفيديو 17)
- `videos/lib/yaqeen.js`: العلامة الثابتة والكلام كلمة كلمة وشخصيات وأدوات الحركة. الـ `scene.html` بيبقى الرسم والتوقيت بس، وبيخلص بـ `Y.start({dur, endcard, caps, render})`.
- الكلام بيتكتب كده: `L('كلمة@1.2 *دهبي@1.5 !أحمر@1.9', نهاية_السطر)`.
- الريندر: `node video-brand/tools/render.js videos/NN-name/scene.html work/vNN/source.mp4 work/vNN/yaqeen-NN-name.mp4 4`. بيشتغل على 4 متصفحات مع بعض، ومش محتاج `render.js` لكل فيديو.
- **كل فيديو بستايل مختلف خالص** (مش بس فكرة مختلفة): 17 كورة تلج، 18 أشعة، 19 حبر على ورق، 20 ستوريهات موبايل، 21 كوميكس، 22 أبيض وأسود ورماد، 23 بوستر سفر قديم، 24 لعبة بيكسل. صاحب القناة طلب التنويع ده.

## تنزيل من تيك توك
لو بعت لينك صفحة: `yt-dlp --flat-playlist` بيجيب القايمة، و`yt-dlp -f "b[vcodec^=h264]/b"` بينزّل. الدومينات المطلوبة في إعدادات الشبكة: `www.tiktok.com`، `v16-webapp-prime.us.tiktok.com`، `v19-webapp-prime.us.tiktok.com`.

اللينك المختصر `vt.tiktok.com/CODE` مقفول، بس `www.tiktok.com/t/CODE` بيفتح نفس الفيديو من غير إذن جديد.

## فيديوهات خلفية للقرآن (من غير صوت)
`videos/25-kharaz`: محاكاة خرز بتكوّن صورة في الآخر. لو طلب واحد زيه، غيّر الصورة في `pic()` والألوان، أو المدة. الجملة اللي فوق بتتغير من `.say`.

## وصلنا لفين
آخر فيديو خلص: **25 (خرز، من غير صوت)**. اللي جاي **26**.
