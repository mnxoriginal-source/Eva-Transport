# EVA Transport – تشغيل المشروع خطوة بخطوة (لأي حد، حتى لو مش فاهم برمجة)

الدليل ده بيشرحلك تعمل إيه بالظبط على **جهاز Windows**، من أول ما تنزّل المشروع من GitHub لحد ما:
1. **الموقع (الويب)** يشتغل في المتصفح.
2. **التطبيق (الموبايل)** يشتغل على محاكي أو على موبايلك.
3. **ترفع أي تعديل** تعمله على GitHub تاني.

> **عايز تشغّل الموقع بس بأسرع طريقة؟** دبل كليك على `START-EVA.cmd` اللي في الفولدر: بيسطّب كل حاجة ناقصة ويشغّل الموقع ويطلّعلك لينك (شوف `START_HERE.md`). الدليل ده للي عايز يعمل كل خطوة بنفسه أو يشغّل تطبيق الموبايل.

> **إزاي تقرا الدليل:** أي حاجة جوه مربع رمادي كده `زي ده` هي **أمر** تنسخه وتلزقه في **PowerShell** وتدوس Enter.
> **PowerShell:** دوس زرار Windows، اكتب `PowerShell`، وافتحه. لو الخطوة قالت **"كـ Administrator"**: كليك يمين على PowerShell ← **Run as administrator** ← Yes.

---

## الجزء 1: تسطيب البرامج (مرة واحدة بس على الجهاز)

1. افتح **PowerShell كـ Administrator**.
2. انسخ الأوامر دي **واحد واحد** (كل سطر لوحده، واستنى لحد ما يخلص قبل اللي بعده):

```powershell
winget install --id Git.Git -e --accept-source-agreements --accept-package-agreements
```
```powershell
winget install --id GitHub.cli -e --accept-source-agreements --accept-package-agreements
```
```powershell
winget install --id Microsoft.DotNet.SDK.11 -e --accept-source-agreements --accept-package-agreements
```
```powershell
winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements
```
```powershell
winget install --id Microsoft.SQLServer.2022.Developer -e --accept-source-agreements --accept-package-agreements
```

   - **Git:** لتنزيل المشروع ورفعه.
   - **GitHub CLI:** لتسجيل الدخول على GitHub.
   - **.NET:** للسيرفر.
   - **Node.js:** للموقع.
   - **SQL Server:** لقاعدة البيانات.
   - لو ظهر سؤال "Do you want to allow…" دوس **Yes**.
   - SQL Server بياخد وقت (ممكن 10–20 دقيقة). سيبه يخلص.
3. **اعمل Restart للجهاز** بعد ما الكل يخلص. ده مهم عشان الأوامر الجديدة تشتغل.

> **للتطبيق بس** (لو هتشغّل الموبايل) محتاج كمان Android Studio و Flutter، وهما في **الجزء 5**. لو عايز الموقع بس، اتخطاهم.

---

## الجزء 2: تنزيل المشروع من GitHub (مرة واحدة)

1. افتح **PowerShell عادي** (مش Administrator).
2. نزّل المشروع في فولدر `D:\Eva-Transport` (لو مفيش D استخدم `C:\Eva-Transport` في كل الدليل):

```powershell
git clone https://github.com/mnxoriginal-source/Eva-Transport.git D:\Eva-Transport
```

3. ادخل الفولدر:

```powershell
cd D:\Eva-Transport
```

> **ليه `git clone` مش Download ZIP؟** عشان لو نزّلته ZIP، مش هتقدر ترفع تعديلاتك على GitHub بسهولة بعدين.

---

## الجزء 3: التجهيز (مرة واحدة)

### 3.1 مفتاح تسجيل الدخول
ده "ختم سري" السيرفر بيستخدمه عشان يعرف إن تسجيل الدخول حقيقي. السيرفر **مش هيشتغل من غيره**، ومش موجود على GitHub عشان الأمان.
الأوامر دي بتعمله لوحدها (مفتاح عشوائي):

```powershell
cd D:\Eva-Transport\Backend\Eva_Transport_API
```
```powershell
dotnet user-secrets set "Jwt:SigningKey" "$([guid]::NewGuid())$([guid]::NewGuid())"
```

لازم يكتب: `Successfully saved Jwt:SigningKey ...`

### 3.2 قاعدة البيانات والحسابات
قاعدة البيانات **مش على GitHub**. السيرفر بيعملها لوحده أول مرة، والسكربت بيضيف الحسابات وبيانات تجربة.

**شباك PowerShell رقم 1** (السيرفر – سيبه مفتوح):

```powershell
cd D:\Eva-Transport\Backend\Eva_Transport_API
```
```powershell
$env:Bootstrap__SetupToken = "eva-first-setup-2026"; dotnet run --launch-profile http-dev-data
```

استنى لحد ما يكتب `Now listening on: http://localhost:5017` (أول مرة ممكن ياخد دقيقة أو اتنين لأنه بيعمل قاعدة البيانات).

**افتح شباك PowerShell تاني (رقم 2)** ونفّذ:

```powershell
cd D:\Eva-Transport
```
```powershell
$env:EVA_API = "http://localhost:5017"; $env:EVA_SETUP_TOKEN = "eva-first-setup-2026"; node Backend/scripts/seed-dev-data.mjs
```

لما يخلص هيكتب إن الحسابات اتعملت.
**بعدها ارجع لشباك 1 ودوس Ctrl+C عشان تقفل السيرفر** (هنشغّله تاني بالطريقة العادية في الجزء 4).

**الحسابات اللي هتدخل بيها:**

| الدور | الإيميل | الباسورد |
|---|---|---|
| مدير (Admin) | `admin@eva-dev.test` | `Admin#Dev2026` |
| موظف | `employee@eva-dev.test` | `Start#Dev2026` |
| سواق أتوبيس | `busdriver@eva-dev.test` | `Start#Dev2026` |
| سواق تراك | `truckdriver@eva-dev.test` | `Start#Dev2026` |

> الموظف والسواقين أول ما يدخلوا، الموقع هيطلب منهم يختاروا باسورد جديد (حروف كبيرة وصغيرة ورقم، 8 حروف أو أكتر). اكتب واحد واحفظه.
> دي كلها **حسابات تجربة** على قاعدة اسمها `Eva_Transport_API_Dev`.

---

## الجزء 4: تشغيل الموقع (كل مرة عايز تشغّل)

محتاج **شباكين PowerShell مفتوحين** طول ما إنت شغّال.

**شباك 1 – السيرفر (الـ API):**

```powershell
cd D:\Eva-Transport\Backend\Eva_Transport_API
```
```powershell
dotnet run --launch-profile http-dev-data-lan
```

استنى `Now listening on: http://0.0.0.0:5017`. **ماتقفلوش.**

**شباك 2 – الموقع:**

```powershell
cd D:\Eva-Transport\Frontend\eva-fleet-navigator-main
```
```powershell
npm install
```
(`npm install` **أول مرة بس**. بعد كده اتخطاه.)
```powershell
npm run dev
```

**افتح المتصفح على:** http://localhost:8080 وادخل بحساب من الجدول اللي فوق.

**عشان تقفل:** دوس **Ctrl+C** في الشباكين (أو اقفلهم).

---

## الجزء 5: تشغيل التطبيق (الموبايل)

السيرفر (شباك 1 من الجزء 4) **لازم يكون شغال** والتطبيق شغّال.

### 5.1 تسطيب Android Studio و Flutter (مرة واحدة)

1. في **PowerShell كـ Administrator**:

```powershell
winget install --id Google.AndroidStudio -e --accept-source-agreements --accept-package-agreements
```

2. افتح **Android Studio** ← Next ← Next (اختار **Standard**) ← Finish، وسيبه ينزّل الـ SDK (حوالي 5 جيجا).
3. **Flutter:**
   - افتح https://docs.flutter.dev/install/archive ← قسم **Windows** ← نزّل آخر نسخة **Stable** (ملف zip).
   - فكّه في `C:\src\` (يبقى عندك `C:\src\flutter\bin`).
4. ضيف Flutter للـ PATH: في **PowerShell عادي**:

```powershell
[Environment]::SetEnvironmentVariable("Path", [Environment]::GetEnvironmentVariable("Path","User") + ";C:\src\flutter\bin", "User")
```

5. **اقفل كل شبابيك PowerShell وافتح واحد جديد**، وبعدين:

```powershell
flutter doctor --android-licenses
```
اكتب **y** على كل سؤال.
```powershell
flutter doctor
```
المهم يكون فيه علامة ✓ قدام **Flutter** و **Android toolchain**.

### 5.2 على المحاكي (أسهل طريقة)

1. افتح **Android Studio** ← **More Actions** ← **Virtual Device Manager** ← **Create Device** ← اختار **Pixel 8** ← Next ← اختار نسخة Android (نزّلها لو طلب) ← Finish ← دوس ▶ عشان يفتح.
2. في **شباك PowerShell جديد (رقم 3)**:

```powershell
cd D:\Eva-Transport\Mobile\eva_mobile
```
```powershell
flutter pub get
```
```powershell
flutter run
```

3. **أول مرة بياخد وقت (10–15 دقيقة).** لما التطبيق يفتح، **استنى 20 ثانية** قبل ما تكتب.
4. ادخل بنفس الحسابات. التطبيق بيكلم السيرفر لوحده على المحاكي (مش محتاج تغيّر حاجة).

### 5.3 على موبايلك الحقيقي (أندرويد)

1. الموبايل والكمبيوتر على **نفس الواي فاي**، وسيرفر شباك 1 شغال.
2. اعمل ملف التطبيق (APK):

```powershell
cd D:\Eva-Transport\Mobile\eva_mobile
```
```powershell
flutter build apk --release -PevaAllowHttp=true
```

   الملف هيبقى في: `D:\Eva-Transport\Mobile\eva_mobile\build\app\outputs\flutter-apk\app-release.apk`
3. افتح البورت في الـ Firewall (**مرة واحدة**، في **PowerShell كـ Administrator**):

```powershell
New-NetFirewallRule -DisplayName "EVA API 5017" -Direction Inbound -Protocol TCP -LocalPort 5017 -Action Allow -Profile Private
```

   ولازم الواي فاي يكون **Private**: Settings ← Network & internet ← Wi-Fi ← اسم الشبكة ← **Private network**.
4. اعرف عنوان الكمبيوتر:

```powershell
ipconfig
```
   دوّر تحت **Wireless LAN adapter Wi-Fi** على **IPv4 Address** (مثلًا `192.168.1.20`).
5. انقل ملف `app-release.apk` للموبايل (كابل USB أو واتساب لنفسك أو Google Drive) وافتحه. لو قال "Install unknown apps" اسمح بيه.
6. افتح التطبيق ← في شاشة الدخول دوس **الإعدادات (الترس)** ← **عنوان الخادم** ← اكتب `http://192.168.1.20:5017` (بالـ IP بتاعك) ← احفظ ← ادخل.

---

## الجزء 6: رفع تعديلاتك على GitHub

### أول مرة بس – تسجيل الدخول على GitHub

```powershell
gh auth login --hostname github.com --git-protocol https --web
```

1. على سؤال **Authenticate Git with your GitHub credentials?** اكتب **Y** ودوس Enter.
2. هيظهر **كود من 8 حروف** (واتنسخ لوحده). دوس **Enter** ← هيفتح المتصفح.
3. ادخل بحساب GitHub، الزق الكود، دوس **Continue**، واستنى 3 ثواني ودوس **Authorize github**.
4. ارجع للـ PowerShell لحد ما يكتب **Logged in as …**.

ولمرة واحدة كمان، عرّف Git على اسمك:

```powershell
git config --global user.name "اسمك"
```
```powershell
git config --global user.email "your-email@example.com"
```

### كل مرة تعدّل حاجة وعايز ترفعها

```powershell
cd D:\Eva-Transport
```
```powershell
git add .
```
```powershell
git commit -m "اكتب هنا وصف قصير للتعديل"
```
```powershell
git push
```

خلاص – افتح https://github.com/mnxoriginal-source/Eva-Transport وهتلاقي التعديل.

> **عشان تجيب آخر نسخة** (لو حد تاني رفع تعديل أو اشتغلت من جهاز تاني): `git pull`
> **ملحوظة:** لازم تكون داخل بحساب GitHub صاحب الريبو (أو حساب ليه صلاحية عليه)، وإلا `git push` هيرفض.

---

## مشاكل ممكن تقابلك وحلها

| المشكلة | الحل |
|---|---|
| `winget` مش معروف | حدّث **App Installer** من Microsoft Store، أو حدّث Windows. |
| `git` أو `dotnet` أو `node` مش معروف | اعمل Restart، أو اقفل PowerShell وافتح واحد جديد. |
| السيرفر بيقول حاجة عن `Jwt:SigningKey` | ارجع للخطوة **3.1** ونفّذها. |
| السيرفر بيقول `Cannot open database` أو `A network-related error` | SQL Server مش شغال: دوس Windows واكتب **Services** ← **SQL Server (MSSQLSERVER)** ← كليك يمين ← **Start**. |
| السكربت في **3.2** قال إن فيه أدمن موجود | يبقى عملته قبل كده، مفيش مشكلة – ادخل بنفس الحسابات. |
| الموقع فتح بس الدخول مش شغال | اتأكد إن شباك السيرفر (شباك 1) شغال ومكتوب فيه `Now listening`. |
| `npm install` طلع أخطاء | اقفل PowerShell، افتح واحد جديد، وجرّب تاني (محتاج نت). |
| `flutter` مش معروف | ارجع لخطوة 5.1 رقم 4، واقفل وافتح PowerShell من جديد. |
| التطبيق على الموبايل بيقول "تعذر الوصول إلى الخادم" | نفس الواي فاي؟ السيرفر شغال؟ عملت أمر الـ Firewall؟ العنوان مكتوب فيه `http://` و `:5017`؟ |
| المحاكي قال "isn't responding" | دوس **Wait** – أول تشغيل بيبقى بطيء. |
| `git push` قال `rejected` | اعمل `git pull` الأول وبعدين `git push`. |
| `git push` وقف وقال `RPC failed` | نفّذ `git config http.postBuffer 524288000` وجرّب `git push` تاني. |

---

## ملخص سريع (بعد أول مرة)

| عايز | تعمل إيه |
|---|---|
| **الموقع** | شباك 1: `dotnet run --launch-profile http-dev-data-lan` (في `Backend\Eva_Transport_API`) ← شباك 2: `npm run dev` (في `Frontend\eva-fleet-navigator-main`) ← افتح http://localhost:8080 |
| **التطبيق على المحاكي** | السيرفر شغال ← شغّل المحاكي ← `flutter run` (في `Mobile\eva_mobile`) |
| **التطبيق على الموبايل** | السيرفر شغال ← سطّب `app-release.apk` ← حط `http://<IP>:5017` في الإعدادات |
| **رفع تعديل** | `git add .` ← `git commit -m "وصف"` ← `git push` |

تفاصيل أكتر: `HOW_TO_RUN.md` (مقارنة الويب بالموبايل) · `SETUP_GUIDE.md` (كل الإعدادات) · `Mobile/eva_mobile/README.md` (التطبيق).
