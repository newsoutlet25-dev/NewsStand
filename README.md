# مشراق

صحيفة عربية مبنية على Next.js وReact وSupabase. الأقسام بالترتيب: المحلية، السياسة، الاقتصاد، الرياضة، الثقافة، الترفيه، منوعات، سياحة وسفر.

## التشغيل

استخدم Node.js 22 ثم `npm ci`. انسخ `.env.example` إلى `.env.local` واضبط رابط Supabase ومفتاح القراءة العام. شغّل `npm run dev` للتطوير أو `npm run build` ثم `npm start` للإنتاج.

## قاعدة البيانات

لتهيئة مشروع جديد، طبّق `supabase/setup.sql` فقط. ملفات SQL المرقمة القديمة توثق تطور النسخة الأولية؛ لا تُطبّقها بعد ملف التهيئة الموحد.

جدول `articles` محمي بسياسات RLS. الزائر يستطيع قراءة الأخبار التي حلّ موعد نشرها فقط، ولا يستطيع الإضافة أو التعديل. يبقى الخبر مسودة عندما يكون `published_at` فارغًا.

يتضمن `content/launch-news.json` الدفعة الحالية من عكاظ: 24 خبرًا، ثلاثة لكل تصنيف، بالنص العربي الكامل والصور الأصلية وروابط المصدر وأسماء الكتّاب وتواريخ النشر. أكد مالك الموقع امتلاكه إذن إعادة نشر النصوص والصور. الصور تُحمّل من روابط عكاظ الأصلية، ويتضمن `additional_images` بقية صور كل خبر. لا يستورد التطبيق هذا الملف تلقائيًا؛ يقرأ الأخبار مباشرة من Supabase. استُبدلت الدفعة السابقة وحُذفت أخبارها الثمانون من القاعدة.

عند غياب متغيري Supabase معًا تظهر بيانات العرض المحلية. إذا ضُبط أحدهما دون الآخر يظهر خطأ إعدادات بدل إخفاء المشكلة ببيانات تجريبية.

## النشر على Render

- النوع: Web Service، والبيئة Node.
- الفرع: `main`، والمجلد الجذري فارغ.
- Build Command: `npm ci && npm run build`
- Start Command: `npm run start -- -H 0.0.0.0`
- أضف `SUPABASE_URL` و`SUPABASE_PUBLISHABLE_KEY` في Environment.
- يستخدم الموقع `https://mshraq.com` للروابط الأساسية وخريطة الموقع والمشاركة.
- فعّل Auto-Deploy ليتبع النشر تحديثات الفرع.

ملفات `.env.local` و`node_modules` و`.next` مستبعدة من Git. لا تحتاج الواجهة إلى مفتاح service_role.

تتوفر `/sitemap.xml` و`/robots.txt` وبيانات NewsArticle ووسوم المشاركة. تبقى الفهرسة معطلة للعرض المحلي أو عند غياب عنوان عام. يعرض توقيع الخبر «فريق التحرير». بيانات المصدر محفوظة داخليًا، وتُخفى خانة المصدر والتعليقات أسفل الصور من الواجهة إلى أن يطلب مالك الموقع إظهارها. لا تتضمن صفحة الخبر مربع ملخص تحت الصورة.

## SiteOps publication statistics

GET /api/siteops/v1/publication-stats accepts inclusive from and to dates (YYYY-MM-DD, up to 31 days). The default timezone is Asia/Riyadh. The supported content_types value is posts. Public JSON includes total_published across all dates and a daily row for every requested date, including empty days. Counts reflect currently published articles. No client credentials are required. The server uses the existing Supabase server key and the function in supabase/011_siteops_publication_stats.sql. Responses are cached internally for up to five minutes and limited to 60 requests per IP per minute per Render instance. All responses carry X-Robots-Tag: noindex.

Run node tests/siteops.mjs to test parameter validation, cache behavior, database failure and rate limiting.

See [public analytics and Search Console setup](docs/public-analytics.md) for the unified JSON endpoint and optional Google authorization.
