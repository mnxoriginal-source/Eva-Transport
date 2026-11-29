// Shared screens (all roles): splash, first-login password, profile, settings, notifications, messages, states.
import { ic, statusBar, bottomNav, appBar, topBar, pageBar, badge, listCard, iconBox, avatar, field, screen, search, chips } from './ui.mjs';

export const sharedScreens = {
  'shared-splash': (ctx) => ({
    html: screen(`
      ${statusBar(ctx)}
      <div class="center-state" style="gap:22px">
        <div class="logo" style="width:120px;height:120px;border-radius:34px;box-shadow:0 0 80px hsl(var(--primary) / 0.35)"><img src="LOGO"></div>
        <div class="col" style="align-items:center;gap:6px"><h1 style="font-size:32px;line-height:38px">EVA Transport</h1>
          <span class="muted">${ctx.L('Fleet Management System', 'نظام إدارة الأسطول')}</span></div>
      </div>
      <div class="col" style="align-items:center;gap:10px;padding-bottom:56px">${ic(ctx, 'loader-circle', 26).replace('<svg', '<svg class="spin"')}<span class="small muted">${ctx.L('Connecting securely…', 'جارٍ الاتصال الآمن…')}</span></div>
      <div class="home-indicator"></div>`),
  }),

  'shared-change-password': (ctx) => ({
    html: screen(`
      ${statusBar(ctx)}
      ${topBar(ctx, ctx.L('Choose your own password', 'اختر كلمة مرور خاصة بك'))}
      <div class="content" style="gap:18px;padding-top:12px">
        <div class="card row" style="background:hsl(var(--primary) / 0.1);border-color:hsl(var(--primary) / 0.35)">${iconBox(ctx, 'key-round')}
          <span class="small" style="flex:1">${ctx.L('You signed in with the password your administrator gave you. Choose a new one that only you know before you continue.', 'لقد سجلت الدخول بكلمة المرور التي أعطاك إياها المسؤول. اختر كلمة مرور جديدة لا يعرفها غيرك قبل المتابعة.')}</span></div>
        ${field(ctx.L('Password from your administrator', 'كلمة المرور من المسؤول'), `${ic(ctx, 'lock', 18)}<span class="grow">••••••••••</span>`)}
        ${field(ctx.L('New password', 'كلمة المرور الجديدة'), `${ic(ctx, 'lock', 18)}<span class="grow" style="color:hsl(var(--foreground))">••••••••••••</span>${ic(ctx, 'eye', 18)}`, true)}
        <div class="col" style="gap:6px"><div class="progress"><i style="width:80%;background:hsl(var(--success))"></i></div>
          <span class="small" style="color:hsl(var(--success-text))">${ctx.L('Strong password', 'كلمة مرور قوية')}</span></div>
        ${field(ctx.L('Confirm password', 'تأكيد كلمة المرور'), `${ic(ctx, 'lock', 18)}<span class="grow">••••••••••••</span>`)}
        <div class="col small muted" style="gap:6px">
          ${[ctx.L('At least 8 characters', '8 أحرف على الأقل'), ctx.L('Upper-case and lower-case letters', 'أحرف كبيرة وصغيرة'), ctx.L('At least one digit', 'رقم واحد على الأقل')].map(r => `<span class="row" style="gap:8px;color:hsl(var(--success-text))">${ic(ctx, 'circle-check', 16)}${r}</span>`).join('')}
        </div>
        <div style="flex:1"></div>
        <button class="btn primary block">${ctx.L('Save and continue', 'حفظ ومتابعة')}</button>
        <span class="small muted" style="text-align:center">${ic(ctx, 'log-out', 14)} ${ctx.L('Sign out', 'تسجيل الخروج')}</span>
      </div>
      <div class="home-indicator"></div>`),
  }),

  'shared-profile': (ctx) => ({
    html: screen(`
      ${statusBar(ctx)}
      ${topBar(ctx, ctx.L('My profile', 'ملفي الشخصي'))}
      <div class="content" style="gap:16px">
        <div class="col" style="align-items:center;gap:8px;padding:8px 0">
          <div class="avatar" style="width:84px;height:84px;font-size:28px;background:hsl(var(--primary) / 0.15);color:hsl(var(--primary-text))">AE</div>
          <h2 style="font-size:22px">${ctx.L('Ahmed Employee', 'أحمد الموظف')}</h2>
          ${badge('primary', ctx.L('Worker', 'عامل'), false)}
        </div>
        ${listCard([
          { lead: iconBox(ctx, 'mail'), title: 'employee@eva-dev.test', sub: ctx.L('Email', 'البريد الإلكتروني') },
          { lead: iconBox(ctx, 'phone'), title: '+20 100 000 0001', sub: ctx.L('Phone', 'الهاتف') },
          { lead: iconBox(ctx, 'building-2'), title: 'EVA Dev Company', sub: ctx.L('Company · Logistics', 'الشركة · اللوجستيات') },
          { lead: iconBox(ctx, 'map-pin'), title: ctx.L('Abbas El Akkad St, Nasr City', 'شارع عباس العقاد، مدينة نصر'), sub: ctx.L('Pickup point', 'نقطة الركوب') },
        ])}
        <div class="row small muted" style="gap:8px;padding:0 4px">${ic(ctx, 'info', 16)}<span>${ctx.L('Only the administrator can edit your profile.', 'المسؤول فقط يمكنه تعديل ملفك الشخصي.')}</span></div>
        <button class="btn outline block">${ic(ctx, 'key-round', 18)}${ctx.L('Change password', 'تغيير كلمة المرور')}</button>
      </div>
      <div class="home-indicator"></div>`),
  }),

  'shared-settings': (ctx) => ({
    html: screen(`
      ${statusBar(ctx)}
      ${pageBar(ctx, ctx.L('More', 'المزيد'))}
      <div class="content" style="gap:14px">
        <div class="card row">${avatar('DA', 48)}<div class="col grow"><span class="label" style="font-size:16px">Dev Administrator</span><span class="small muted">admin@eva-dev.test</span></div>${ic(ctx, ctx.fwd, 20)}</div>
        ${listCard([
          { lead: iconBox(ctx, 'chart-column'), title: ctx.L('Analytics', 'التحليلات'), trail: ic(ctx, ctx.fwd, 18) },
          { lead: iconBox(ctx, 'message-square'), title: ctx.L('Messages', 'الرسائل'), trail: `<span class="dot" style="position:static">2</span>` },
        ])}
        <span class="caps" style="padding:0 4px">${ctx.L('App', 'التطبيق')}</span>
        ${listCard([
          { lead: iconBox(ctx, 'languages'), title: ctx.L('Language', 'اللغة'), trail: `<span class="seg" style="width:130px"><span class="${ctx.lang === 'en' ? 'on' : ''}">EN</span><span class="${ctx.lang === 'ar' ? 'on' : ''}">عربي</span></span>` },
          { lead: iconBox(ctx, 'palette'), title: ctx.L('Theme', 'المظهر'), trail: `<span class="seg" style="width:130px"><span class="${ctx.theme === 'dark' ? 'on' : ''}">${ic(ctx, 'moon', 16)}</span><span class="${ctx.theme === 'light' ? 'on' : ''}">${ic(ctx, 'sun', 16)}</span></span>` },
          { lead: iconBox(ctx, 'bell-ring'), title: ctx.L('Push notifications', 'إشعارات الهاتف'), trail: '<div class="toggle on"></div>' },
          { lead: iconBox(ctx, 'settings'), title: ctx.L('System status', 'حالة النظام'), sub: ctx.L('API connected · dev database', 'الخادم متصل · قاعدة بيانات تجريبية'), trail: ic(ctx, ctx.fwd, 18) },
        ])}
        <button class="btn block" style="background:hsl(var(--destructive) / 0.12);color:hsl(var(--destructive-text))">${ic(ctx, 'log-out', 18)}${ctx.L('Sign out', 'تسجيل الخروج')} · v1.0.0</button>
      </div>
      ${bottomNav(ctx, 'admin', 'nav.more')}`),
  }),

  'shared-notifications': (ctx) => {
    const items = [
      ['bus', '', ctx.L('Your bus is about 1 km away', 'حافلتك على بُعد كيلومتر تقريباً'), ctx.L('Bus #12 · arriving in ~3 min', 'حافلة رقم 12 · تصل خلال ~3 دقائق'), ctx.L('now', 'الآن'), true],
      ['clock', 'warning', ctx.L('Trip delayed', 'تأخرت الرحلة'), ctx.L('Morning shift · Heavy traffic (+10 min)', 'وردية الصباح · ازدحام مروري (+10 دقائق)'), ctx.L('8 min', '8 د'), true],
      ['message-square', '', ctx.L('New message from Hassan Mahmoud', 'رسالة جديدة من حسن محمود'), ctx.L('"I am at the gate"', '"أنا عند البوابة"'), ctx.L('20 min', '20 د'), false],
      ['file-text', 'success', ctx.L('Report resolved', 'تم حل البلاغ'), ctx.L('Air conditioning not working', 'التكييف لا يعمل'), ctx.L('yesterday', 'أمس'), false],
      ['route', '', ctx.L('New trip assigned', 'تم تعيين رحلة جديدة'), ctx.L('Tomorrow 07:00 · Route A', 'غداً 07:00 · المسار A'), ctx.L('yesterday', 'أمس'), false],
    ];
    return {
      html: screen(`
        ${statusBar(ctx)}
        ${pageBar(ctx, ctx.L('Notifications', 'الإشعارات'), ctx.L('2 unread', '2 غير مقروءة'), 'check-check')}
        <div class="content" style="gap:12px">
          ${chips([ctx.L('All', 'الكل'), ctx.L('Unread', 'غير مقروءة'), ctx.L('Trips', 'الرحلات'), ctx.L('Reports', 'البلاغات')])}
          <div class="card" style="padding:4px 16px">${items.map(([icon, tone, title, sub, time, unread], i) => `
            <div class="row" style="padding:12px 0;align-items:flex-start;${i ? 'border-top:1px solid hsl(var(--border))' : ''}">
              ${iconBox(ctx, icon, tone)}
              <div class="col grow" style="gap:2px"><span class="label" style="${unread ? '' : 'font-weight:400'}">${title}</span><span class="small muted">${sub}</span></div>
              <div class="col" style="align-items:flex-end;gap:6px"><span class="small muted">${time}</span>${unread ? '<span class="pulse" style="background:hsl(var(--primary));box-shadow:none"></span>' : ''}</div>
            </div>`).join('')}
          </div>
        </div>
        ${bottomNav(ctx, 'worker', 'nav.alerts')}`),
    };
  },

  'shared-conversations': (ctx) => ({
    html: screen(`
      ${statusBar(ctx)}
      ${pageBar(ctx, ctx.L('Messages', 'الرسائل'), '', 'square-pen')}
      <div class="content" style="gap:12px">
        ${search(ctx, ctx.L('Search conversations', 'ابحث في المحادثات'))}
        <div class="card" style="padding:4px 16px">${[
          ['HM', ctx.L('Hassan Mahmoud', 'حسن محمود'), ctx.L('I am at the gate', 'أنا عند البوابة'), '07:14', 2],
          ['DA', ctx.L('Dev Administrator', 'مسؤول النظام'), ctx.L('Tomorrow the bus leaves at 6:45', 'غداً تتحرك الحافلة 6:45'), ctx.L('Yesterday', 'أمس'), 0],
          [ic(ctx, 'megaphone', 20), ctx.L('All workers · Horizon', 'كل العمال · Horizon'), ctx.L('Admin: Holiday schedule attached', 'المسؤول: جدول العطلة مرفق'), ctx.L('Mon', 'الإثنين'), 0],
          ['KS', ctx.L('Karim Saeed', 'كريم سعيد'), ctx.L('You: Thanks!', 'أنت: شكراً!'), ctx.L('Sun', 'الأحد'), 0],
        ].map(([av, name, last, time, unread], i) => `
          <div class="row" style="padding:12px 0;${i ? 'border-top:1px solid hsl(var(--border))' : ''}">
            ${avatar(av, 48)}
            <div class="col grow" style="gap:2px"><span class="label">${name}</span><span class="small muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${last}</span></div>
            <div class="col" style="align-items:flex-end;gap:6px"><span class="small muted">${time}</span>${unread ? `<span class="dot" style="position:static">${unread}</span>` : ''}</div>
          </div>`).join('')}
        </div>
      </div>
      ${bottomNav(ctx, 'worker', 'nav.messages')}`),
  }),

  'shared-chat': (ctx) => ({
    html: screen(`
      ${statusBar(ctx)}
      <header class="appbar"><div class="icon-btn">${ctx.icon(ctx.back)}</div>${avatar('HM')}
        <div class="title"><span class="label" style="font-size:16px">${ctx.L('Hassan Mahmoud', 'حسن محمود')}</span><div class="sub row" style="gap:6px"><span class="pulse"></span>${ctx.L('Bus driver · online', 'سائق حافلة · متصل')}</div></div>
        <div class="icon-btn">${ctx.icon('phone')}</div></header>
      <div class="content" style="gap:10px;padding-top:12px">
        <span class="small muted" style="align-self:center;padding:4px 10px;border-radius:99px;background:hsl(var(--secondary))">${ctx.L('Today', 'اليوم')}</span>
        <div class="bubble in">${ctx.L('Good morning! I am 5 minutes away.', 'صباح الخير! أنا على بُعد 5 دقائق.')}<span class="meta">07:08</span></div>
        <div class="bubble out">${ctx.L('I will be late', 'سأتأخر')} ⏱<span class="meta">07:10 ✓✓</span></div>
        <div class="bubble out">${ctx.L('About 3 minutes, sorry!', 'حوالي 3 دقائق، آسف!')}<span class="meta">07:10 ✓✓</span></div>
        <div class="bubble in">${ctx.L('No problem, I will wait at the gate.', 'لا مشكلة، سأنتظر عند البوابة.')}<span class="meta">07:12</span></div>
        <div class="bubble in">${ctx.L('I am at the gate', 'أنا عند البوابة')}<span class="meta">07:14</span></div>
        <div style="flex:1"></div>
        <div class="row" style="gap:8px">${[ctx.L('On my way', 'في الطريق'), ctx.L('Please stop here', 'من فضلك توقف هنا')].map(q => `<span class="fchip">${q}</span>`).join('')}</div>
      </div>
      <div class="row" style="padding:10px 12px 34px;gap:8px;border-top:1px solid hsl(var(--border));background:hsl(var(--nav))">
        <div class="input grow" style="height:48px;border-radius:99px">${ctx.L('Type a message…', 'اكتب رسالة…')}</div>
        <div class="icon-btn" style="width:48px;height:48px;border-radius:99px;background:hsl(var(--primary));color:hsl(var(--primary-foreground))">${ic(ctx, 'send', 20).replace('<svg', ctx.lang === 'ar' ? '<svg style="transform:scaleX(-1)"' : '<svg')}</div>
      </div>
      <div class="home-indicator"></div>`),
  }),

  // ───────── States ─────────
  'shared-state-loading': (ctx) => ({
    html: screen(`
      ${statusBar(ctx)}
      ${pageBar(ctx, ctx.L('Trips', 'الرحلات'), ctx.L('Loading…', 'جارٍ التحميل…'))}
      <div class="content" style="gap:12px">
        ${[0, 1, 2, 3].map(() => `<div class="card col" style="gap:10px"><div class="row"><div class="skeleton" style="width:40px;height:40px"></div><div class="col grow" style="gap:8px"><div class="skeleton" style="height:14px;width:70%"></div><div class="skeleton" style="height:12px;width:45%"></div></div></div><div class="skeleton" style="height:10px"></div></div>`).join('')}
      </div>
      ${bottomNav(ctx, 'admin', 'nav.manage')}`),
  }),

  'shared-state-empty': (ctx) => ({
    html: screen(`
      ${statusBar(ctx)}
      ${pageBar(ctx, ctx.L('Deliveries', 'التوصيلات'))}
      <div class="center-state">
        <div class="big" style="background:hsl(var(--primary) / 0.12);color:hsl(var(--primary-text))">${ctx.icon('inbox')}</div>
        <h2 style="font-size:20px">${ctx.L('No deliveries today', 'لا توجد توصيلات اليوم')}</h2>
        <span class="muted">${ctx.L('New deliveries assigned by your administrator will appear here. Pull down to refresh.', 'ستظهر هنا التوصيلات الجديدة التي يحددها المسؤول. اسحب لأسفل للتحديث.')}</span>
      </div>
      ${bottomNav(ctx, 'truck', 'nav.deliveries')}`),
  }),

  'shared-state-error': (ctx) => ({
    html: screen(`
      ${statusBar(ctx)}
      ${pageBar(ctx, ctx.L('Reports', 'البلاغات'))}
      <div class="center-state">
        <div class="big" style="background:hsl(var(--destructive) / 0.12);color:hsl(var(--destructive-text))">${ctx.icon('circle-alert')}</div>
        <h2 style="font-size:20px">${ctx.L('Could not load data.', 'تعذر تحميل البيانات.')}</h2>
        <span class="muted">${ctx.L('The server did not answer. Your data is safe – try again in a moment.', 'لم يستجب الخادم. بياناتك آمنة – حاول مرة أخرى بعد قليل.')}</span>
        <button class="btn primary" style="margin-top:8px">${ic(ctx, 'refresh-cw', 18)}${ctx.L('Retry', 'إعادة المحاولة')}</button>
      </div>
      ${bottomNav(ctx, 'admin', 'nav.reports')}`),
  }),

  'shared-state-offline': (ctx) => ({
    html: screen(`
      ${statusBar(ctx)}
      <div class="row small" style="gap:8px;padding:10px 16px;background:hsl(var(--warning) / 0.15);color:hsl(var(--warning-text))">${ic(ctx, 'wifi-off', 16)}<span class="grow">${ctx.L('You are offline. Showing the last saved data.', 'أنت غير متصل. يتم عرض آخر بيانات محفوظة.')}</span><b>${ctx.L('Retry', 'إعادة')}</b></div>
      ${appBar(ctx, ctx.L('Good morning, Ahmed', 'صباح الخير يا أحمد'), ctx.L('Last updated 07:02', 'آخر تحديث 07:02'))}
      <div class="content">
        <div class="card row" style="opacity:.75">${iconBox(ctx, 'bus')}<div class="col grow"><span class="label">${ctx.L('Live ETA unavailable offline', 'الوقت المتوقع غير متاح بدون اتصال')}</span><span class="small muted">${ctx.L('Reconnects automatically', 'يعيد الاتصال تلقائياً')}</span></div></div>
        <div class="card col" style="gap:10px"><span class="caps">${ctx.L('Next Bus', 'الحافلة التالية')}</span>
          <div class="row"><div class="col grow"><span class="small muted">${ctx.L('Departure', 'موعد التحرك')}</span><span class="value" style="font-size:22px">07:20</span></div>
          <div class="col grow"><span class="small muted">${ctx.L('Your Stop', 'محطتك')}</span><span class="label">${ctx.L('Abbas El Akkad St', 'شارع عباس العقاد')}</span></div></div></div>
        <div class="card row small muted" style="gap:10px">${ic(ctx, 'send', 18)}<span>${ctx.L('Messages you send now are kept and sent when you are back online.', 'الرسائل التي ترسلها الآن تُحفظ وتُرسل عند عودة الاتصال.')}</span></div>
      </div>
      ${bottomNav(ctx, 'worker', 'nav.home')}`),
  }),
};
