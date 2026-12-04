# EVA Transport – تعليمات التشغيل (الويب والموبايل)

المشروع **3 أجزاء**:

| الجزء | الفولدر | إيه هو |
|---|---|---|
| **الـ API (السيرفر)** | `Backend/Eva_Transport_API` | ASP.NET Core + SQL Server. **الويب والموبايل الاتنين بيكلموه**، فلازم يكون شغال الأول دايمًا. |
| **الويب** | `Frontend/eva-fleet-navigator-main` | موقع React بيفتح في المتصفح. |
| **الموبايل** | `Mobile/eva_mobile` | تطبيق Flutter لأندرويد (على المحاكي أو على موبايل حقيقي). |

> الحسابات واحدة في الويب والموبايل: أي حساب بيدخل من الاتنين. حسابات التجربة موجودة في `START_HERE.md` (نسخة العرض) و `SETUP_GUIDE.md` (بيانات التطوير).

---

## الفرق بين الويب والموبايل

| | الويب | الموبايل |
|---|---|---|
| بيشتغل فين | المتصفح (كمبيوتر أو موبايل) | تطبيق أندرويد (محاكي أو موبايل حقيقي) |
| البرامج المطلوبة | .NET 11 + SQL Server + **Node.js** | .NET 11 + SQL Server + **Flutter + Android SDK** (أو ملف APK جاهز بس للموبايل الحقيقي) |
| بروفايل الـ API | `http-dev-data` (الجهاز ده بس) | `http-dev-data-lan` (عشان الموبايل يوصله على نفس الواي فاي) |
| العنوان | http://localhost:8080 | المحاكي: `http://10.0.2.2:5017` (جاهز لوحده) · الموبايل: `http://<IP الجهاز>:5017` من الإعدادات |
| أوامر التشغيل | `npm install` ثم `npm run dev` | `flutter run` أو تسطيب `app-release.apk` |
| مشاركة موقع السواق (GPS) | بتشتغل والصفحة مفتوحة بس | **بتفضل شغالة والشاشة مقفولة** (إشعار ثابت فيه "Stop sharing") |
| إدارة البيانات (إضافة وتعديل شركات وعربيات وسواقين وصيانة) | كاملة | عرض بس، ما عدا المستخدمين والرحلات الجديدة والبلاغات |
| الإشعارات والشات اللايف | آه (SignalR) | آه (SignalR) + أرقام على التبويبات وشريط "أنت غير متصل" |

---

## أولًا: الحاجات اللي محتاجها (مرة واحدة)

1. **.NET 11 SDK** و **SQL Server** (Express أو Developer) – للـ API.
2. **Node.js 20+** – للويب.
3. **Flutter 3.44 + Android Studio (Android SDK + محاكي)** – للموبايل بس، ولو هتشغّل من الكود.
   لو هتسطّب ملف APK جاهز على موبايلك مش محتاج Flutter.
4. مفتاح تسجيل الدخول للـ API (مرة واحدة على أي جهاز جديد، **ماينفعش يترفع على GitHub**):

   ```powershell
   cd Backend/Eva_Transport_API
   dotnet user-secrets set "Jwt:SigningKey" "<اكتب هنا كلام عشوائي طويل 48 حرف أو أكتر>"
   ```

   تفاصيل قاعدة البيانات وأول حساب أدمن في `SETUP_GUIDE.md` (الأقسام 2 و 3 و 5).

> **جهاز جديد وعايز تعرض بسرعة؟** دبل كليك على `START-EVA.cmd`: بيسطّب الناقص ويشغّل الموقع واللينك (التفاصيل في `START_HERE.md`).

---

## ثانيًا: تشغيل الـ API (لازم الأول)

افتح Terminal وسيبه مفتوح:

**للويب بس:**
```powershell
cd Backend/Eva_Transport_API
dotnet run --launch-profile http-dev-data
```

**للموبايل (أو للويب والموبايل مع بعض):**
```powershell
cd Backend/Eva_Transport_API
dotnet run --launch-profile http-dev-data-lan
```

- البروفايلين دول بيستخدموا قاعدة **التجربة** `Eva_Transport_API_Dev`، مش البيانات الحقيقية.
- لما تشوف `Now listening on: http://...:5017` يبقى اشتغل.
- اختبار سريع: افتح http://localhost:5017/api/auth/status في المتصفح، المفروض يظهر كلام JSON.

---

## ثالثًا: تشغيل الويب

Terminal تاني:

```powershell
cd Frontend/eva-fleet-navigator-main
npm install
npm run dev
```

- `npm install` أول مرة بس (أو لما المكتبات تتغير).
- افتح **http://localhost:8080** وادخل بأي حساب.
- الويب بيبعت الطلبات للـ API على 5017 لوحده (proxy)، مش محتاج تغيّر حاجة.

---

## رابعًا: تشغيل الموبايل

### (أ) على المحاكي (من الكود)

1. شغّل الـ API بـ `http-dev-data-lan` (فوق).
2. افتح المحاكي من Android Studio ← Device Manager، أو:
   ```powershell
   & "$env:ANDROID_HOME\emulator\emulator.exe" -avd Pixel_8_API_36
   ```
3. Terminal تالت:
   ```powershell
   cd Mobile/eva_mobile
   flutter pub get
   flutter run
   ```
4. أول مرة بياخد وقت (Gradle ممكن 10–15 دقيقة). **استنى حوالي 20 ثانية بعد ما التطبيق يفتح قبل ما تكتب.**
5. التطبيق بيكلم `http://10.0.2.2:5017` لوحده (ده عنوان جهازك من جوه المحاكي).

تحريك الـ GPS في المحاكي (لتجربة مشاركة الموقع): `adb emu geo fix <longitude> <latitude>`
مثال: `adb emu geo fix 31.3301 30.0566`

### (ب) على موبايل حقيقي (أندرويد)

1. الموبايل والجهاز **على نفس الواي فاي**.
2. شغّل الـ API بـ `http-dev-data-lan`.
3. اعرف IP الجهاز: اكتب `ipconfig` وخد **IPv4 Address** بتاع الواي فاي (مثلًا `192.168.1.20`).
4. افتح البورت 5017 في الـ Firewall – افتح **PowerShell كـ Administrator** ونفّذ مرة واحدة:
   ```powershell
   New-NetFirewallRule -DisplayName "EVA API 5017" -Direction Inbound -Protocol TCP -LocalPort 5017 -Action Allow -Profile Private
   ```
   (لازم الواي فاي يكون Private: Settings ← Network & internet ← Wi-Fi ← الشبكة بتاعتك ← Private.)
5. من متصفح الموبايل افتح `http://<IP الجهاز>:5017/api/auth/status` – لو ظهر JSON يبقى تمام.
6. اعمل ملف الـ APK (أو خده جاهز):
   ```powershell
   cd Mobile/eva_mobile
   flutter build apk --release -PevaAllowHttp=true
   ```
   الملف: `Mobile/eva_mobile/build/app/outputs/flutter-apk/app-release.apk`
7. انقله للموبايل وافتحه (اسمح بـ "Install unknown apps").
8. افتح التطبيق ← زرار **الإعدادات** في شاشة الدخول ← **عنوان الخادم** ← `http://<IP الجهاز>:5017` ← احفظ وادخل.

> `-PevaAllowHttp=true` بيخلّي التطبيق يقبل `http://` عشان يكلم الجهاز على الشبكة. لو الـ API اتنشر على HTTPS، ابنِ من غيره.

---

## خامسًا: الاختبارات (اختياري)

| الجزء | الأمر | المتوقع |
|---|---|---|
| الـ API | `cd Backend; dotnet test Eva_Transport_API.Tests` (اقفل الـ API الأول) | 62 نجحوا |
| الويب | `cd Frontend/eva-fleet-navigator-main; npx vitest run` | 113 نجحوا |
| الموبايل | `cd Mobile/eva_mobile; flutter analyze; flutter test` | No issues · 49 نجحوا |

---

## لو حصلت مشكلة

| المشكلة | الحل |
|---|---|
| الـ API مش راضي يشتغل وبيقول حاجة عن `Jwt:SigningKey` | نفّذ أمر `dotnet user-secrets set "Jwt:SigningKey" ...` اللي فوق. |
| `Cannot open database` | SQL Server مش شغال، أو قاعدة `Eva_Transport_API_Dev` مش موجودة – شوف `SETUP_GUIDE.md` القسم 2. |
| الويب بيفتح بس مفيش بيانات / خطأ في الدخول | اتأكد إن الـ API شغال على 5017. |
| `dotnet test` بيقول الملف `Eva_Transport_API.exe` مستخدم | اقفل الـ API الأول (Ctrl+C في الشباك بتاعه). |
| التطبيق على الموبايل بيقول "تعذر الوصول إلى الخادم" | نفس الواي فاي؟ الـ API بـ `http-dev-data-lan`؟ قاعدة الـ Firewall؟ العنوان في الإعدادات فيه `http://` و `:5017`؟ |
| المحاكي ظهر عليه "isn't responding" أول ما التطبيق فتح | دوس Wait. نسخة الـ debug بطيئة في الأول – استنى 20 ثانية قبل ما تكتب. |
| الخريطة رمادي | النت فاصل، أو استنى ثواني لحد ما الخريطة تحمّل. |

---

## ملفات مهمة

- `START_HERE.md` – عرض سريع على جهاز جديد (دبل كليك) + الحسابات.
- `SETUP_GUIDE.md` – كل الإعدادات (قاعدة البيانات، الأسرار، أول أدمن، النشر).
- `Mobile/eva_mobile/README.md` – تفاصيل تطبيق الموبايل.
- `docs/FINAL_SUMMARY.md` – ملخص الشغل كله · `docs/ERD.md` – رسم قاعدة البيانات · `docs/design/mobile/` – تصميم الموبايل.
