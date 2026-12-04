# تجهيز تطبيق روضة لنظام Android وGoogle Play

## الهوية المعتمدة

- اسم العرض: روضة
- Android application ID: `com.rawda.app`
- الموقع: `https://rawda-alimimalimorad-7917.vercel.app`
- Web App Manifest: `https://rawda-alimimalimorad-7917.vercel.app/manifest.webmanifest`
- التقنية: Trusted Web Activity (TWA) عبر Bubblewrap.

## لماذا TWA؟

يعرض الموقع الحالي داخل تجربة Android بملء الشاشة باستخدام متصفح موثوق، دون إنشاء تطبيق منفصل أو نقل قاعدة بيانات Supabase. تبقى المصادقة والبيانات على خدمات RAWDA الحالية.

## خطوات إنشاء مشروع Android

يتطلب إنشاء الحزمة بيئة Android build على جهاز مطوّر أو بيئة CI موثوقة:

1. تثبيت Node.js واتباع تعليمات Bubblewrap الرسمية لتثبيت JDK وAndroid SDK.
2. تثبيت Bubblewrap:
   `npm install --global @bubblewrap/cli`
3. إنشاء مشروع Android في مجلد منفصل عن تطبيق Next.js:
   `bubblewrap init --manifest=https://rawda-alimimalimorad-7917.vercel.app/manifest.webmanifest --directory=./android-twa`
4. أثناء المعالج، تأكيد:
   - Package ID: `com.rawda.app`
   - App name: `روضة`
   - Host: `rawda-alimimalimorad-7917.vercel.app`
   - Start URL: `/`
   - Theme color: `#247a4b`
   - Orientation: `portrait`
5. الاحتفاظ بمفتاح التوقيع وكلمات مروره في مكان آمن خارج Git. لا ترفع ملف keystore أو كلمات المرور إلى المستودع.
6. بناء التطبيق:
   `bubblewrap build`
7. استخدام ملف Android App Bundle الناتج `app-release-bundle.aab` لاختبارات Google Play الداخلية.

## التحقق من ملكية الموقع (Digital Asset Links)

بعد إنشاء مفتاح التوقيع وتهيئة Google Play App Signing، يجب نشر الملف التالي في المسار:

`https://rawda-alimimalimorad-7917.vercel.app/.well-known/assetlinks.json`

يحتوي الملف على package name وبصمة SHA-256 لشهادة **App signing certificate** الظاهرة في Play Console. لا تستخدم بصمة Upload key بدلاً منها عند تفعيل Play App Signing. لا تنشر ملفاً وهمياً أو بصمة غير مؤكدة.

## قبل الإطلاق العام

- اختبار تسجيل الدخول والخروج وتدفق موافقة ولي الأمر.
- اختبار فتح الروابط والتنقل داخل النطاق.
- اختبار رفع/عرض/تنزيل ومشاركة الوسائط على أجهزة Android.
- التأكد من Digital Asset Links وظهور TWA دون شريط متصفح.
- إعداد صفحة المتجر: الوصف العربي، لقطات الشاشة، الأيقونة، سياسة الخصوصية، وتصنيف المحتوى.
- إكمال متطلبات حساب مطوّر Google Play وسياسات الاختبار والمراجعة الحالية.

## حدود هذه المرحلة

هذا الدليل يثبت الهوية والطريقة المعتمدة، لكنه ليس ملف AAB موقعاً ولا يعني أن التطبيق نُشر في Google Play. إنشاء الحزمة النهائية يتطلب بناء Android ومفتاح توقيع محفوظاً بأمان، كما أن ملف Digital Asset Links لا يمكن إكماله قبل معرفة بصمة شهادة التوقيع النهائية.
