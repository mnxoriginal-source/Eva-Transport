// Employee, bus driver and truck driver screens (besides the two home screens in screens.mjs).
import { ic, statusBar, bottomNav, appBar, topBar, pageBar, badge, listCard, iconBox, avatar, field, textarea, screen, chips, segmented, sheet, fab } from './ui.mjs';

// Cairo coordinates for the demo maps (Nasr City / Ring Road).
const ROUTE_A = [[30.0848, 31.3115], [30.0790, 31.3200], [30.0745, 31.3205], [30.0700, 31.3290], [30.0650, 31.3330], [30.0596, 31.3392], [30.0525, 31.3470]];
const DELIVERY = [[29.9720, 30.9440], [29.9905, 31.0370], [30.0180, 31.1420], [30.0420, 31.2160], [30.0610, 31.2830], [30.0760, 31.3370]];

const reportForm = (ctx, vehicle) => `
  <div class="col" style="gap:10px"><span class="caps">${ctx.L('Problem type', 'نوع المشكلة')}</span>
    <div class="row" style="gap:8px;flex-wrap:wrap">${[[ctx.L('Breakdown', 'عطل'), true], [ctx.L('Accident', 'حادث'), false], [ctx.L('Road blocked', 'طريق مغلق'), false], [ctx.L('Other', 'أخرى'), false]].map(([c, on]) => `<span class="fchip ${on ? 'on' : ''}">${c}</span>`).join('')}</div></div>
  ${field(ctx.L('Title', 'العنوان'), `<span style="color:hsl(var(--foreground))">${ctx.L('Engine overheating', 'ارتفاع حرارة المحرك')}</span>`, true)}
  ${textarea(ctx.L('Description', 'الوصف'), ctx.L('Temperature light came on near the Ring Road exit…', 'ظهرت لمبة الحرارة قرب مخرج الطريق الدائري…'), false)}
  <div class="row" style="gap:10px">
    <div class="chip grow">${ic(ctx, vehicle === 'truck' ? 'truck' : 'bus', 16)}${vehicle === 'truck' ? ctx.L('Truck #3', 'شاحنة رقم 3') : ctx.L('Bus #12', 'حافلة رقم 12')}</div>
    <div class="chip grow">${ic(ctx, 'locate-fixed', 16)}${ctx.L('Current location', 'الموقع الحالي')}</div>
  </div>
  <div class="row" style="gap:10px"><div class="chip">${ic(ctx, 'camera', 16)}${ctx.L('Photo', 'صورة')}</div><div class="chip">${ic(ctx, 'paperclip', 16)}${ctx.L('File', 'ملف')}</div>
    <span class="small muted grow">${ctx.L('JPG, PNG, WEBP or PDF · max 10 MB', 'JPG أو PNG أو WEBP أو PDF · حتى 10 ميجابايت')}</span></div>
  <button class="btn primary block">${ic(ctx, 'send', 18)}${ctx.L('Send report', 'إرسال البلاغ')}</button>`;

export const driverScreens = {
  // ───────── Employee ─────────
  'employee-map': (ctx) => ({
    html: screen(`
      ${statusBar(ctx)}
      <div id="mapE" class="map full" style="position:absolute;inset:44px 0 84px 0"></div>
      <div class="row" style="position:absolute;top:56px;inset-inline:16px;gap:8px;z-index:500">
        <div class="card row grow" style="padding:10px 14px;gap:8px">${ic(ctx, 'map-pin', 18)}<span class="label">${ctx.L('Live map', 'الخريطة الحية')}</span></div>
        <div class="icon-btn" style="background:hsl(var(--card))">${ctx.icon('locate-fixed')}</div></div>
      <div class="card col" style="position:absolute;inset-inline:12px;bottom:96px;gap:12px;z-index:500;box-shadow:0 10px 40px rgba(0,0,0,.4)">
        <div class="row">${iconBox(ctx, 'bus')}<div class="col grow"><span class="label" style="font-size:16px">${ctx.L('Your bus arrives in ~6 min', 'تصل حافلتك خلال ~6 دقيقة')}</span><span class="small muted">${ctx.L('Bus #12 · 32 km/h · 2.1 km away', 'حافلة رقم 12 · 32 كم/س · على بُعد 2.1 كم')}</span></div></div>
        <div class="progress"><i style="width:72%"></i></div>
        <div class="row small muted" style="gap:14px"><span class="row" style="gap:6px"><span class="pulse"></span>${ctx.L('Live', 'مباشر')}</span><span class="row" style="gap:6px"><i style="width:14px;height:3px;background:#ffc528;display:inline-block"></i>${ctx.L('Planned route', 'المسار المخطط')}</span><span class="row" style="gap:6px"><i style="width:10px;height:10px;border-radius:9px;background:#22c55e;display:inline-block"></i>${ctx.L('Your stop', 'محطتك')}</span></div>
      </div>
      ${bottomNav(ctx, 'worker', 'nav.map')}`),
    maps: [{ id: 'mapE', route: ROUTE_A.slice(0, 6), markers: [{ at: [30.0700, 31.3290], kind: 'bus' }, { at: [30.0596, 31.3392], kind: 'me' }, { at: [30.0790, 31.3200], kind: 'stop' }, { at: [30.0650, 31.3330], kind: 'stop' }], pad: [110, 40, 300, 40] }],
  }),

  'employee-report': (ctx) => ({
    html: screen(`
      ${statusBar(ctx)}
      ${pageBar(ctx, ctx.L('My reports', 'بلاغاتي'), ctx.L('Follow the status and replies', 'تابع الحالة والردود'))}
      <div class="content" style="gap:12px">
        ${chips([ctx.L('All', 'الكل'), ctx.L('Open', 'مفتوحة'), ctx.L('Resolved', 'تم حلها')])}
        ${listCard([
          { lead: iconBox(ctx, 'file-text', 'warning'), title: ctx.L('Air conditioning not working', 'التكييف لا يعمل'), sub: ctx.L('Bus #12 · today 07:30', 'حافلة رقم 12 · اليوم 07:30'), trail: badge('warning', ctx.L('In progress', 'قيد التنفيذ')) },
          { lead: iconBox(ctx, 'file-text', 'success'), title: ctx.L("Can't come tomorrow", 'لن أحضر غداً'), sub: ctx.L('Request · yesterday', 'طلب · أمس'), trail: badge('success', ctx.L('Resolved', 'تم الحل')) },
          { lead: iconBox(ctx, 'file-text', 'destructive'), title: ctx.L('Change my pickup point', 'تغيير نقطة الركوب'), sub: ctx.L('Request · 3 days ago', 'طلب · منذ 3 أيام'), trail: badge('destructive', ctx.L('Rejected', 'مرفوض')) },
        ])}
        <div class="card col" style="gap:8px"><div class="row"><span class="label grow">${ctx.L('Reply from the administrator', 'رد المسؤول')}</span><span class="small muted">${ctx.L('yesterday', 'أمس')}</span></div>
          <span class="small muted">${ctx.L('"Noted – the driver knows you will not ride tomorrow."', '"تم – السائق يعلم أنك لن تركب غداً."')}</span></div>
      </div>
      ${fab(ctx, 'plus', ctx.L('New report', 'بلاغ جديد'))}
      ${bottomNav(ctx, 'worker', 'nav.report')}`),
  }),

  'employee-report-sheet': (ctx) => ({
    html: screen(sheet(ctx, `${statusBar(ctx)}${pageBar(ctx, ctx.L('My reports', 'بلاغاتي'))}<div class="content"></div>${bottomNav(ctx, 'worker', 'nav.report')}`,
      ctx.L('Report a problem', 'الإبلاغ عن مشكلة'), `
      <div class="col" style="gap:10px"><span class="caps">${ctx.L('Type', 'النوع')}</span>
        <div class="row" style="gap:8px;flex-wrap:wrap">${[[ctx.L('Request', 'طلب'), true], [ctx.L('Incident', 'حادثة'), false], [ctx.L('Bus problem', 'مشكلة في الحافلة'), false]].map(([c, on]) => `<span class="fchip ${on ? 'on' : ''}">${c}</span>`).join('')}</div></div>
      ${field(ctx.L('Title', 'العنوان'), `<span style="color:hsl(var(--foreground))">${ctx.L("Can't come tomorrow", 'لن أحضر غداً')}</span>`, true)}
      ${textarea(ctx.L('Describe your issue', 'اوصف مشكلتك'), ctx.L('Describe your issue...', 'اوصف مشكلتك...'))}
      <div class="row" style="gap:10px"><div class="chip">${ic(ctx, 'camera', 16)}${ctx.L('Photo', 'صورة')}</div><div class="chip">${ic(ctx, 'paperclip', 16)}${ctx.L('File', 'ملف')}</div></div>
      <button class="btn primary block">${ic(ctx, 'send', 18)}${ctx.L('Submit Report', 'إرسال البلاغ')}</button>`)),
  }),

  // ───────── Bus driver ─────────
  'busdriver-route': (ctx) => ({
    html: screen(`
      ${statusBar(ctx)}
      <div id="mapB" class="map full" style="position:absolute;inset:44px 0 84px 0"></div>
      <div class="card row" style="position:absolute;top:56px;inset-inline:12px;z-index:500;gap:12px;background:hsl(var(--primary));color:hsl(var(--primary-foreground));border:0">
        ${ic(ctx, 'navigation', 26)}<div class="col grow" style="gap:0"><span class="small" style="opacity:.8">${ctx.L('Next stop · 2 of 5', 'المحطة التالية · 2 من 5')}</span><span class="label" style="font-size:17px">${ctx.L('Makram Ebeid St · ~4 min', 'شارع مكرم عبيد · ~4 دقائق')}</span></div>
        <span class="value" style="font-size:20px">1.3 ${ctx.L('km', 'كم')}</span></div>
      <div class="col" style="position:absolute;inset-inline-end:12px;top:150px;gap:8px;z-index:500"><div class="icon-btn" style="background:hsl(var(--card))">${ctx.icon('plus')}</div><div class="icon-btn" style="background:hsl(var(--card))">${ctx.icon('locate-fixed')}</div></div>
      <div class="card col" style="position:absolute;inset-inline:12px;bottom:96px;z-index:500;gap:10px;box-shadow:0 10px 40px rgba(0,0,0,.4)">
        <div class="row">${avatar('NA')}<div class="col grow"><span class="label">${ctx.L('Nour Ashraf · waiting', 'نور أشرف · تنتظر')}</span><span class="small muted">${ctx.L('Makram Ebeid St · pickup #2', 'شارع مكرم عبيد · استلام رقم 2')}</span></div></div>
        <div class="row" style="gap:10px"><button class="btn sm grow" style="background:hsl(var(--success) / 0.15);color:hsl(var(--success-text))">${ic(ctx, 'check', 16)}${ctx.L('Picked up', 'تم الاستلام')}</button><button class="btn sm grow" style="background:hsl(var(--destructive) / 0.12);color:hsl(var(--destructive-text))">${ic(ctx, 'user-x', 16)}${ctx.L('Absent', 'غائب')}</button></div>
        <div class="row small muted" style="gap:6px"><span class="pulse"></span>${ctx.L('Sharing location · follow mode on', 'جارٍ مشاركة الموقع · وضع التتبع مفعّل')}</div>
      </div>
      ${bottomNav(ctx, 'bus', 'nav.route')}`),
    maps: [{ id: 'mapB', route: ROUTE_A, markers: [{ at: [30.0745, 31.3205], kind: 'bus' }, { at: [30.0700, 31.3290], kind: 'worker' }, { at: [30.0650, 31.3330], kind: 'stop' }, { at: [30.0596, 31.3392], kind: 'worker' }, { at: [30.0525, 31.3470], kind: 'stop' }], pad: [140, 40, 280, 70] }],
  }),

  'busdriver-workers': (ctx) => {
    const ws = [
      ['MA', ctx.L('Mona Adel', 'منى عادل'), ctx.L('Tayaran St · 06:58', 'شارع الطيران · 06:58'), 'absent'],
      ['NA', ctx.L('Nour Ashraf', 'نور أشرف'), ctx.L('Makram Ebeid St · 07:05', 'شارع مكرم عبيد · 07:05'), 'picked'],
      ['AE', ctx.L('Ahmed Employee', 'أحمد الموظف'), ctx.L('Abbas El Akkad St · ~07:20', 'شارع عباس العقاد · ~07:20'), 'next'],
      ['YK', ctx.L('Youssef Kamal', 'يوسف كمال'), ctx.L('Mostafa El Nahas · ~07:28', 'مصطفى النحاس · ~07:28'), 'waiting'],
      ['SM', ctx.L('Sara Magdy', 'سارة مجدي'), ctx.L('Zaker Hussein · ~07:35', 'ذاكر حسين · ~07:35'), 'waiting'],
    ];
    return {
      html: screen(`
        ${statusBar(ctx)}
        ${pageBar(ctx, ctx.L('Worker pickup list', 'قائمة استلام العمال'), ctx.L('Morning shift · 1 picked up · 1 absent · 3 left', 'وردية الصباح · 1 تم استلامه · 1 غائب · 3 متبقون'))}
        <div class="content" style="gap:12px">
          ${segmented([ctx.L('In order', 'بالترتيب'), ctx.L('Waiting', 'ينتظرون'), ctx.L('Done', 'تم')])}
          <div class="card" style="padding:4px 14px">${ws.map(([av, name, sub, st], i) => `
            <div class="row" style="padding:12px 0;${i ? 'border-top:1px solid hsl(var(--border))' : ''};${st === 'next' ? 'margin:0 -14px;padding-inline:14px;background:hsl(var(--primary) / 0.08)' : ''}">
              <div class="avatar" style="width:30px;height:30px;font-size:12px;${st === 'next' ? 'background:hsl(var(--primary));color:hsl(var(--primary-foreground))' : ''}">${i + 1}</div>
              <div class="col grow" style="gap:2px"><span class="label">${name}</span><span class="small muted">${sub}</span></div>
              ${st === 'absent' ? badge('destructive', ctx.L('Absent', 'غائب')) : st === 'picked' ? badge('success', ctx.L('Picked up', 'تم الاستلام'))
                : `<div class="icon-btn" style="width:44px;height:44px;background:hsl(var(--success) / 0.15);color:hsl(var(--success-text))">${ctx.icon('check')}</div><div class="icon-btn" style="width:44px;height:44px;background:hsl(var(--destructive) / 0.12);color:hsl(var(--destructive-text))">${ctx.icon('user-x')}</div>`}
            </div>`).join('')}
          </div>
          <div class="card row small" style="gap:10px;background:hsl(var(--warning) / 0.1);border-color:hsl(var(--warning) / 0.4)">${ic(ctx, 'message-square', 18)}<span class="grow"><b>${ctx.L('Youssef Kamal', 'يوسف كمال')}:</b> ${ctx.L('"I will be late"', '"سأتأخر"')}</span><span class="muted">07:16</span></div>
        </div>
        ${bottomNav(ctx, 'bus', 'nav.workers')}`),
    };
  },

  'busdriver-delay-sheet': (ctx) => ({
    html: screen(sheet(ctx, `${statusBar(ctx)}${appBar(ctx, ctx.L('Good morning, Hassan', 'صباح الخير يا حسن'), ctx.L('Bus Driver · Bus #12', 'سائق حافلة · حافلة رقم 12'))}<div class="content"></div>${bottomNav(ctx, 'bus', 'nav.home')}`,
      ctx.L('Update Bus Status', 'تحديث حالة الحافلة'), `
      <span class="small muted">${ctx.L('Workers on this trip and the administrator are notified.', 'يتم إشعار عمال هذه الرحلة والمسؤول.')}</span>
      <div class="col" style="gap:10px">${[['car-front', ctx.L('Heavy Traffic', 'ازدحام مروري'), true], ['construction', ctx.L('Road Blocked', 'طريق مسدود'), false], ['wrench', ctx.L('Breakdown', 'عطل'), false]].map(([icon, label, on]) => `
        <div class="row" style="padding:14px;border-radius:14px;border:1px solid ${on ? 'hsl(var(--primary))' : 'hsl(var(--border))'};${on ? 'background:hsl(var(--primary) / 0.08)' : ''}">${iconBox(ctx, icon, on ? '' : 'warning')}<span class="label grow">${label}</span><span style="width:22px;height:22px;border-radius:99px;border:2px solid ${on ? 'hsl(var(--primary))' : 'hsl(var(--border))'};display:grid;place-items:center">${on ? '<i style="width:10px;height:10px;border-radius:9px;background:hsl(var(--primary))"></i>' : ''}</span></div>`).join('')}</div>
      <div class="col" style="gap:10px"><span class="caps">${ctx.L('Expected delay', 'التأخير المتوقع')}</span>${`<div class="row" style="gap:8px">${['+5', '+10', '+15', '+30'].map((m, i) => `<span class="fchip ${i === 1 ? 'on' : ''}" style="flex:1;justify-content:center">${m} ${ctx.L('min', 'د')}</span>`).join('')}</div>`}</div>
      ${field(ctx.L('Note (optional)', 'ملاحظة (اختياري)'), ctx.L('Accident on Salah Salem', 'حادث على صلاح سالم'))}
      <button class="btn primary block">${ctx.L('Mark trip delayed', 'تسجيل تأخر الرحلة')}</button>`)),
  }),

  'busdriver-report-sheet': (ctx) => ({
    html: screen(sheet(ctx, `${statusBar(ctx)}${pageBar(ctx, ctx.L('Reports', 'التقارير'))}<div class="content"></div>${bottomNav(ctx, 'bus', 'nav.reports')}`,
      ctx.L('Report a breakdown', 'الإبلاغ عن عطل'), reportForm(ctx, 'bus'))),
  }),

  'busdriver-location-permission': (ctx) => ({
    html: screen(`
      ${statusBar(ctx)}
      ${topBar(ctx, ctx.L('Location sharing', 'مشاركة الموقع'))}
      <div class="center-state" style="gap:16px;justify-content:flex-start;padding-top:24px">
        <div class="big" style="background:hsl(var(--success) / 0.15);color:hsl(var(--success-text))">${ctx.icon('satellite-dish')}</div>
        <h2 style="font-size:22px">${ctx.L('Share your location while you drive', 'شارك موقعك أثناء القيادة')}</h2>
        <span class="muted">${ctx.L('Workers see when the bus reaches their stop. Only the administrator and the passengers of your active trip can see it.', 'يعرف العمال متى تصل الحافلة إلى محطتهم. لا يراه إلا المسؤول وركاب رحلتك النشطة.')}</span>
      </div>
      <div class="dialog-scrim"></div>
      <div class="sysdialog">
        <div style="align-self:center;color:#8ab4f8">${ic(ctx, 'map-pin', 28)}</div>
        <div style="text-align:center;font-size:20px;line-height:28px">${ctx.L('Allow <b>EVA Transport</b> to access this device’s location?', 'السماح لتطبيق <b>EVA Transport</b> بالوصول إلى موقع هذا الجهاز؟')}</div>
        <div class="row" style="gap:12px;justify-content:center;font-size:13px"><div class="col" style="align-items:center;gap:6px"><span style="width:84px;height:84px;border-radius:99px;border:3px solid #8ab4f8;display:grid;place-items:center">${ic(ctx, 'locate-fixed', 30)}</span>${ctx.L('Precise', 'دقيق')}</div><div class="col" style="align-items:center;gap:6px;opacity:.6"><span style="width:84px;height:84px;border-radius:99px;border:1px solid currentColor;display:grid;place-items:center">${ic(ctx, 'map', 30)}</span>${ctx.L('Approximate', 'تقريبي')}</div></div>
        <div class="opt">${ctx.L('While using the app', 'أثناء استخدام التطبيق')}</div>
        <div class="opt">${ctx.L('Only this time', 'هذه المرة فقط')}</div>
        <div class="opt">${ctx.L("Don't allow", 'عدم السماح')}</div>
      </div>
      <div class="card small" style="position:absolute;inset-inline:24px;bottom:40px;gap:8px;display:flex">${ic(ctx, 'info', 16)}<span>${ctx.L('Next, choose “Allow all the time” so sharing continues when the screen is off.', 'بعد ذلك اختر "السماح طوال الوقت" لتستمر المشاركة والشاشة مغلقة.')}</span></div>`),
  }),

  'busdriver-gps-notification': (ctx) => ({
    html: screen(`
      <div style="position:absolute;inset:0;background:linear-gradient(180deg,#1f2a36,#0b0f14)"></div>
      <div class="statusbar" style="position:relative;color:#fff"><span>9:41</span><span class="icons">${ctx.icon('signal')}${ctx.icon('wifi')}${ctx.icon('battery-full')}</span></div>
      <div style="position:relative;padding:8px 16px;color:#e8eaed;font-family:'Roboto','Inter','Noto Sans Arabic',sans-serif">
        <div style="font-size:44px;font-weight:300;padding:8px 8px 4px">9:41</div>
        <div style="font-size:14px;opacity:.8;padding:0 8px 16px">${ctx.L('Sunday, 29 November', 'الأحد، 29 نوفمبر')}</div>
        <div style="border-radius:24px;background:rgba(48,50,56,.95);padding:16px;display:flex;flex-direction:column;gap:10px">
          <div class="row small" style="gap:8px;opacity:.85"><span class="logo" style="width:20px;height:20px;border-radius:6px"><img src="LOGO"></span>EVA Transport · ${ctx.L('now', 'الآن')}<span class="grow"></span>${ic(ctx, 'chevron-down', 16)}</div>
          <div class="row" style="gap:12px;align-items:flex-start">
            <div class="col grow" style="gap:2px"><span style="font-weight:600;font-size:15px">${ctx.L('Sharing location · Bus #12', 'جارٍ مشاركة الموقع · حافلة رقم 12')}</span>
            <span style="font-size:13px;opacity:.8">${ctx.L('Morning shift in progress · next stop Makram Ebeid St (~4 min)', 'وردية الصباح قيد التنفيذ · المحطة التالية شارع مكرم عبيد (~4 دقائق)')}</span></div>
            <span style="width:40px;height:40px;border-radius:99px;background:#22c55e22;color:#4ade80;display:grid;place-items:center">${ic(ctx, 'satellite-dish', 20)}</span></div>
          <div class="row" style="gap:10px"><span style="flex:1;height:40px;border-radius:99px;background:rgba(138,180,248,.18);color:#8ab4f8;display:grid;place-items:center;font-weight:500;font-size:14px">${ctx.L('Open trip', 'فتح الرحلة')}</span><span style="flex:1;height:40px;border-radius:99px;background:rgba(242,139,130,.18);color:#f28b82;display:grid;place-items:center;font-weight:500;font-size:14px">${ctx.L('Stop sharing', 'إيقاف المشاركة')}</span></div>
        </div>
        <div style="margin-top:14px;border-radius:24px;background:rgba(48,50,56,.7);padding:14px 16px;font-size:13px;opacity:.85" class="row">${ic(ctx, 'info', 16)}<span>${ctx.L('This notification stays while sharing runs in the background (Android foreground service).', 'يبقى هذا الإشعار طالما المشاركة تعمل في الخلفية (خدمة أندرويد في المقدمة).')}</span></div>
      </div>
      <div class="home-indicator" style="background:rgba(255,255,255,.5)"></div>`),
  }),

  // ───────── Truck driver ─────────
  'truckdriver-home': (ctx) => ({
    html: screen(`
      ${statusBar(ctx)}
      ${appBar(ctx, ctx.L('Good morning, Karim', 'صباح الخير يا كريم'), ctx.L('Truck Driver · Truck #3', 'سائق شاحنة · شاحنة رقم 3'), 1)}
      <div class="content">
        <div class="card col" style="gap:14px;border-color:hsl(var(--primary) / 0.4)">
          <div class="row"><span class="caps grow">${ctx.L('Current delivery', 'التوصيلة الحالية')}</span>${badge('primary', ctx.L('On the road', 'في الطريق'))}</div>
          <div class="row" style="align-items:stretch;gap:12px">
            <div class="col" style="align-items:center;padding-top:6px;gap:0"><i style="width:12px;height:12px;border-radius:9px;border:3px solid hsl(var(--muted-foreground))"></i><i style="flex:1;width:2px;background:hsl(var(--border));margin:4px 0"></i><i style="width:12px;height:12px;border-radius:9px;background:hsl(var(--primary))"></i></div>
            <div class="col grow" style="gap:14px"><div class="col" style="gap:0"><span class="small muted">${ctx.L('From · 06:30', 'من · 06:30')}</span><span class="label">${ctx.L('6th of October factory', 'مصنع 6 أكتوبر')}</span></div>
              <div class="col" style="gap:0"><span class="small muted">${ctx.L('To · ETA 09:10', 'إلى · الوصول 09:10')}</span><span class="label">${ctx.L('Ring Road warehouse', 'مخزن الطريق الدائري')}</span></div></div>
          </div>
          <div class="row small" style="gap:8px;padding:10px 12px;border-radius:12px;background:hsl(var(--secondary))">${ic(ctx, 'package', 16)}<span class="grow">${ctx.L('Ceramic tiles · 120 boxes · #DL-2045', 'بلاط سيراميك · 120 صندوق · #DL-2045')}</span></div>
          <div class="row" style="gap:10px"><button class="btn warning grow">${ic(ctx, 'clock', 18)}${ctx.L('Delay', 'تأخير')}</button><button class="btn primary grow">${ic(ctx, 'flag', 18)}${ctx.L('Delivered', 'تم التسليم')}</button></div>
        </div>
        <div class="card row">${iconBox(ctx, 'satellite-dish', 'success')}<div class="col grow"><span class="label">${ctx.L('Sharing location', 'جارٍ مشاركة الموقع')}</span><span class="small muted">${ctx.L('Last sent 6 s ago · 64 km/h', 'آخر إرسال منذ 6 ث · 64 كم/س')}</span></div><div class="toggle on"></div></div>
        <div class="row" style="gap:12px">
          <div class="card col grow" style="gap:4px"><span class="value">3</span><span class="small muted">${ctx.L('Deliveries today', 'توصيلات اليوم')}</span></div>
          <div class="card col grow" style="gap:4px"><span class="value">1</span><span class="small muted">${ctx.L('Completed', 'مكتملة')}</span></div>
        </div>
      </div>
      ${bottomNav(ctx, 'truck', 'nav.home')}`),
  }),

  'truckdriver-deliveries': (ctx) => ({
    html: screen(`
      ${statusBar(ctx)}
      ${pageBar(ctx, ctx.L('Deliveries', 'التوصيلات'), ctx.L('Sunday, 29 November', 'الأحد، 29 نوفمبر'))}
      <div class="content" style="gap:12px">
        ${segmented([ctx.L('Today', 'اليوم'), ctx.L('Upcoming', 'القادمة'), ctx.L('Done', 'المنتهية')])}
        ${[
          ['primary', ctx.L('On the road', 'في الطريق'), '#DL-2045', ctx.L('6th of October → Ring Road', '6 أكتوبر ← الطريق الدائري'), ctx.L('Ceramic tiles · 120 boxes', 'بلاط سيراميك · 120 صندوق'), '06:30 – 09:10'],
          ['muted', ctx.L('Scheduled', 'مجدولة'), '#DL-2046', ctx.L('Ring Road → El Obour', 'الطريق الدائري ← العبور'), ctx.L('Empty pallets', 'منصات فارغة'), '11:00 – 12:30'],
          ['success', ctx.L('Delivered', 'تم التسليم'), '#DL-2041', ctx.L('El Obour → 10th of Ramadan', 'العبور ← العاشر من رمضان'), ctx.L('Packaging rolls', 'لفائف تغليف'), '05:00 – 06:10'],
        ].map(([tone, st, ref, path, cargo, time]) => `
          <div class="card col" style="gap:10px">
            <div class="row"><span class="label grow" style="font-size:16px">${path}</span>${badge(tone, st)}</div>
            <div class="row small muted" style="gap:14px"><span class="row" style="gap:6px">${ic(ctx, 'package', 14)}${cargo}</span></div>
            <div class="row small muted" style="gap:14px"><span class="row" style="gap:6px">${ic(ctx, 'clock', 14)}${time}</span><span class="row" style="gap:6px">${ic(ctx, 'file-text', 14)}${ref}</span><span class="grow"></span>${ic(ctx, ctx.fwd, 18)}</div>
          </div>`).join('')}
      </div>
      ${bottomNav(ctx, 'truck', 'nav.deliveries')}`),
  }),

  'truckdriver-delivery-detail': (ctx) => ({
    html: screen(`
      ${statusBar(ctx)}
      ${topBar(ctx, '#DL-2046', ctx.L('Delivery details', 'تفاصيل التوصيلة'), 'phone')}
      <div class="content" style="gap:12px">
        <div id="mapT" class="map" style="height:180px"></div>
        <div class="card col" style="gap:12px">
          <div class="row"><span class="caps grow">${ctx.L('Status', 'الحالة')}</span>${badge('muted', ctx.L('Scheduled', 'مجدولة'))}</div>
          <div class="row"><div class="col grow"><span class="small muted">${ctx.L('From', 'من')}</span><span class="label">${ctx.L('Ring Road warehouse', 'مخزن الطريق الدائري')}</span></div><div class="col grow"><span class="small muted">${ctx.L('To', 'إلى')}</span><span class="label">${ctx.L('El Obour market', 'سوق العبور')}</span></div></div>
          <div class="divider"></div>
          <div class="row"><div class="col grow"><span class="small muted">${ctx.L('Planned', 'المخطط')}</span><span class="label">11:00 – 12:30</span></div><div class="col grow"><span class="small muted">${ctx.L('Cargo', 'الحمولة')}</span><span class="label">${ctx.L('Empty pallets · 40', 'منصات فارغة · 40')}</span></div></div>
        </div>
        <div style="flex:1"></div>
        <button class="btn primary block">${ic(ctx, 'play', 18)}${ctx.L('Start delivery', 'بدء التوصيلة')}</button>
        <div class="row" style="gap:10px"><button class="btn outline grow">${ic(ctx, 'clock', 18)}${ctx.L('Delay', 'تأخير')}</button><button class="btn outline grow">${ic(ctx, 'triangle-alert', 18)}${ctx.L('Report', 'إبلاغ')}</button></div>
      </div>
      <div class="home-indicator"></div>`),
    maps: [{ id: 'mapT', route: [[30.0760, 31.3370], [30.1030, 31.3620], [30.1500, 31.4100], [30.1920, 31.4560]], markers: [{ at: [30.0760, 31.3370], kind: 'truck' }, { at: [30.1920, 31.4560], kind: 'me' }], pad: [30, 30, 30, 30] }],
  }),

  'truckdriver-route': (ctx) => ({
    html: screen(`
      ${statusBar(ctx)}
      <div id="mapR" class="map full" style="position:absolute;inset:44px 0 84px 0"></div>
      <div class="card row" style="position:absolute;top:56px;inset-inline:12px;z-index:500;gap:12px">${iconBox(ctx, 'truck')}
        <div class="col grow" style="gap:0"><span class="label" style="font-size:16px">${ctx.L('To Ring Road warehouse', 'إلى مخزن الطريق الدائري')}</span><span class="small muted">${ctx.L('27 km · ETA 09:10 · 64 km/h', '27 كم · الوصول 09:10 · 64 كم/س')}</span></div></div>
      <div class="card col" style="position:absolute;inset-inline:12px;bottom:96px;z-index:500;gap:10px;box-shadow:0 10px 40px rgba(0,0,0,.4)">
        <div class="row small muted" style="gap:14px"><span class="row" style="gap:6px"><i style="width:14px;height:3px;background:#ffc528;display:inline-block"></i>${ctx.L('GPS trail', 'مسار GPS')}</span><span class="row" style="gap:6px"><span class="pulse"></span>${ctx.L('Sharing location', 'جارٍ مشاركة الموقع')}</span></div>
        <div class="row" style="gap:10px"><button class="btn warning grow sm">${ic(ctx, 'clock', 16)}${ctx.L('Delay', 'تأخير')}</button><button class="btn primary grow sm">${ic(ctx, 'flag', 16)}${ctx.L('Delivered', 'تم التسليم')}</button></div>
      </div>
      ${bottomNav(ctx, 'truck', 'nav.route')}`),
    maps: [{ id: 'mapR', route: DELIVERY, markers: [{ at: [30.0420, 31.2160], kind: 'truck' }, { at: [30.0760, 31.3370], kind: 'me' }, { at: [29.9720, 30.9440], kind: 'stop' }], pad: [130, 40, 220, 40] }],
  }),

  'truckdriver-report-sheet': (ctx) => ({
    html: screen(sheet(ctx, `${statusBar(ctx)}${pageBar(ctx, ctx.L('Reports', 'التقارير'))}<div class="content"></div>${bottomNav(ctx, 'truck', 'nav.reports')}`,
      ctx.L('Report a road problem', 'الإبلاغ عن مشكلة في الطريق'), reportForm(ctx, 'truck'))),
  }),
};
