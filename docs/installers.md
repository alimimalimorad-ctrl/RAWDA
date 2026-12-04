# تطبيق روضة للهاتف والكمبيوتر

## الهوية

- الاسم: روضة
- Android application ID: `com.rawda.app`
- موقع التشغيل: https://rawda-alimimalimorad-7917.vercel.app
- قاعدة البيانات والحسابات: نفس خدمات RAWDA الحالية
- أيقونة التطبيق: `app/icon.svg`

## Android

المشروع في `android/` يستخدم Trusted Web Activity عبر AndroidX Browser. لذلك يفتح الموقع داخل تجربة تطبيق Android ويستفيد من Chrome، بما في ذلك تدفقات تسجيل الدخول التي تحتاج المتصفح.

يُنتج سير العمل ملف APK تجريبياً موقّعاً بمفتاح Debug تلقائياً. وعند إضافة أسرار توقيع الإصدار إلى GitHub Actions، ينتج أيضاً APK إصدار موقّع بالمفتاح الدائم.

### أسرار GitHub المطلوبة لإصدار APK الدائم

من مستودع GitHub افتح Settings → Secrets and variables → Actions → New repository secret، ثم أضف:

- `RAWDA_ANDROID_KEYSTORE_BASE64`: محتوى ملف keystore بعد تحويله إلى Base64.
- `RAWDA_ANDROID_KEYSTORE_PASSWORD`: كلمة مرور keystore.
- `RAWDA_ANDROID_KEY_PASSWORD`: كلمة مرور المفتاح.

اسم المفتاح ثابت: `rawda`.

لا تضع ملف keystore أو كلمات المرور داخل المستودع. احتفظ بنسخة احتياطية خارج GitHub.

### Digital Asset Links

يوجد ملف الربط في `public/.well-known/assetlinks.json` ببصمة شهادة مفتاح الإصدار الذي أُنشئ لهذا المشروع. بعد نشر هذا التغيير على الموقع، يمكن لـ Android التحقق من أن التطبيق مرتبط بنطاق RAWDA وعرضه كتطبيق موثوق بملء الشاشة.

## Windows

تنتج حزمة NSIS بامتداد `.exe` لنظام Windows x64، مع اسم «روضة» واختصار على سطح المكتب وقائمة ابدأ. التطبيق يعرض الموقع الحي نفسه؛ لذلك يحتاج اتصال إنترنت.

## إنشاء الملفات

سير العمل `.github/workflows/build-installers.yml` ينشئ:

- `RAWDA-Android-debug-APK` للاختبار الأولي.
- `RAWDA-Android-release-APK` بعد ضبط أسرار التوقيع.
- `RAWDA-Windows-x64-Installer` لتثبيت Windows.

ملفات البناء تظهر في GitHub Actions → Build RAWDA Installers → Artifacts.

## ملاحظات الإصدار

- لم يتم نشر التطبيق على Google Play.
- APK التجريبي الموقّع بمفتاح Debug ليس بديلاً عن APK الإصدار الموقّع بمفتاح RAWDA الدائم.
- لم يتم تضمين أي مفاتيح خاصة أو كلمات مرور في المستودع.
- يتطلب أول اختبار على جهاز Android التأكد من فتح الموقع وتسجيل الدخول والتنقل والرجوع.
