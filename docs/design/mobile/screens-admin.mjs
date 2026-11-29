// Administrator screens: dashboard, live map, manage hub, management lists, edit sheet, reports, report detail, analytics.
import { ic, statusBar, bottomNav, appBar, topBar, pageBar, badge, listCard, iconBox, avatar, field, screen, chips, segmented, sheet, fab, search, stat } from './ui.mjs';

/** Generic searchable management list (Users, Companies, Employees, Fleet, Drivers, Trips, Maintenance). */
const manageList = (ctx, { title, sub, searchText, filters, rows, fabLabel, seg }) => screen(`
  ${statusBar(ctx)}
  ${topBar(ctx, title, sub, 'sliders-horizontal')}
  <div class="content" style="gap:12px">
    ${search(ctx, searchText)}
    ${seg ? segmented(seg) : chips(filters)}
    ${listCard(rows)}
  </div>
  ${fab(ctx, 'plus', fabLabel)}
  ${bottomNav(ctx, 'admin', 'nav.manage')}`);

const more = (ctx) => `<div class="icon-btn" style="width:36px;height:36px;background:transparent">${ic(ctx, 'ellipsis-vertical', 18)}</div>`;

export const adminScreens = {
  'admin-dashboard': (ctx) => ({
    html: screen(`
      ${statusBar(ctx)}
      ${appBar(ctx, ctx.L('Dashboard', 'لوحة التحكم'), ctx.L('Administrator · all companies', 'مسؤول النظام · كل الشركات'), 2)}
      <div class="content" style="gap:12px">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          ${stat(ctx, 'users', '2', ctx.L('Total Workers', 'إجمالي العمال'), '', ctx.L('2 active', '2 نشط'))}
          ${stat(ctx, 'bus', '1/1', ctx.L('Active Buses', 'الحافلات النشطة'))}
          ${stat(ctx, 'route', '3', ctx.L('Trips today', 'رحلات اليوم'), '', ctx.L('1 live', '1 مباشرة'))}
          ${stat(ctx, 'triangle-alert', '2', ctx.L('Open Reports', 'البلاغات المفتوحة'), 'warning')}
        </div>
        <div class="card col" style="gap:4px;padding-bottom:6px">
          <div class="row" style="margin-bottom:4px"><span class="caps grow">${ctx.L('Recent activity', 'النشاط الأخير')}</span><span class="small" style="color:hsl(var(--primary-text));font-weight:600">${ctx.L('See all', 'عرض الكل')}</span></div>
          ${[['bus', '', ctx.L('Bus trip #5: In progress', 'رحلة الحافلة #5: قيد التنفيذ'), ctx.L('16 min ago', 'منذ 16 د')], ['clock', 'warning', ctx.L('Bus trip #4: Delayed · Heavy traffic', 'رحلة الحافلة #4: متأخرة · ازدحام'), ctx.L('40 min ago', 'منذ 40 د')], ['file-text', 'destructive', ctx.L('New report: Engine overheating', 'بلاغ جديد: ارتفاع حرارة المحرك'), ctx.L('1 h ago', 'منذ ساعة')]].map(([i, t, a, b], n) => `
            <div class="row" style="padding:10px 0;${n ? 'border-top:1px solid hsl(var(--border))' : ''}">${iconBox(ctx, i, t)}<div class="col grow" style="gap:0"><span class="label" style="font-size:13px">${a}</span><span class="small muted">${b}</span></div></div>`).join('')}
        </div>
        <div class="row" style="gap:10px"><div class="chip grow">${ic(ctx, 'route', 16)}${ctx.L('New trip', 'رحلة جديدة')}</div><div class="chip grow">${ic(ctx, 'megaphone', 16)}${ctx.L('Broadcast', 'رسالة جماعية')}</div></div>
      </div>
      ${bottomNav(ctx, 'admin', 'nav.dashboard')}`),
  }),

  'admin-map': (ctx) => ({
    html: screen(`
      ${statusBar(ctx)}
      <div id="mapA" class="map full" style="position:absolute;inset:44px 0 84px 0"></div>
      <div class="col" style="position:absolute;top:56px;inset-inline:12px;z-index:500;gap:10px">
        <div class="card row" style="padding:10px 14px;gap:10px">${ic(ctx, 'search', 18)}<span class="muted grow">${ctx.L('Find a vehicle or driver', 'ابحث عن مركبة أو سائق')}</span></div>
        <div class="row" style="gap:8px">${[[ctx.L('All · 4', 'الكل · 4'), true], [ctx.L('Buses · 2', 'حافلات · 2'), false], [ctx.L('Trucks · 2', 'شاحنات · 2'), false]].map(([c, on]) => `<span class="fchip ${on ? 'on' : ''}" style="background:${on ? '' : 'hsl(var(--card))'}">${c}</span>`).join('')}</div>
      </div>
      <div class="card col" style="position:absolute;inset-inline:12px;bottom:96px;z-index:500;gap:10px;box-shadow:0 10px 40px rgba(0,0,0,.4)">
        <div class="row">${iconBox(ctx, 'bus')}<div class="col grow"><span class="label">${ctx.L('Bus #12 · Hassan Mahmoud', 'حافلة رقم 12 · حسن محمود')}</span><span class="small muted">${ctx.L('Morning shift · 32 km/h · updated 5 s ago', 'وردية الصباح · 32 كم/س · منذ 5 ث')}</span></div>${badge('primary', ctx.L('Live', 'مباشر'))}</div>
        <div class="row" style="gap:10px"><button class="btn sm secondary grow">${ic(ctx, 'message-square', 16)}${ctx.L('Message', 'مراسلة')}</button><button class="btn sm secondary grow">${ic(ctx, 'route', 16)}${ctx.L('Trip', 'الرحلة')}</button></div>
      </div>
      ${bottomNav(ctx, 'admin', 'nav.map')}`),
    maps: [{ id: 'mapA', center: [30.065, 31.30], zoom: 11.3, markers: [{ at: [30.0745, 31.3205], kind: 'bus' }, { at: [30.1180, 31.3440], kind: 'bus' }, { at: [30.0420, 31.2160], kind: 'truck' }, { at: [30.0040, 31.4300], kind: 'truck' }] }],
  }),

  'admin-manage': (ctx) => ({
    html: screen(`
      ${statusBar(ctx)}
      ${pageBar(ctx, ctx.L('Manage', 'الإدارة'), ctx.L('People, fleet and trips', 'الأشخاص والأسطول والرحلات'))}
      <div class="content" style="gap:12px">
        ${search(ctx, ctx.L('Search everything', 'ابحث في كل شيء'))}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          ${[['users', ctx.L('Users', 'المستخدمون'), ctx.L('4 accounts', '4 حسابات')], ['building-2', ctx.L('Companies', 'الشركات'), ctx.L('1 company', 'شركة واحدة')], ['id-card', ctx.L('Employees', 'الموظفون'), ctx.L('2 employees', 'موظفان')], ['bus', ctx.L('Fleet', 'الأسطول'), ctx.L('1 bus · 1 truck', 'حافلة · شاحنة')], ['user', ctx.L('Drivers', 'السائقون'), ctx.L('2 drivers', 'سائقان')], ['route', ctx.L('Trips', 'الرحلات'), ctx.L('3 today', '3 اليوم')], ['wrench', ctx.L('Maintenance', 'الصيانة'), ctx.L('1 open', '1 مفتوح')], ['settings', ctx.L('System', 'النظام'), ctx.L('Healthy', 'سليم')]].map(([i, t, s]) => `
            <div class="card col" style="gap:10px;padding:14px">${iconBox(ctx, i)}<div class="col" style="gap:0"><span class="label" style="font-size:15px">${t}</span><span class="small muted">${s}</span></div></div>`).join('')}
        </div>
      </div>
      ${bottomNav(ctx, 'admin', 'nav.manage')}`),
  }),

  'admin-users': (ctx) => ({
    html: manageList(ctx, {
      title: ctx.L('Users', 'المستخدمون'), sub: ctx.L('4 accounts', '4 حسابات'), searchText: ctx.L('Search name or email', 'ابحث بالاسم أو البريد'),
      filters: [ctx.L('All', 'الكل'), ctx.L('Admins', 'المسؤولون'), ctx.L('Drivers', 'السائقون'), ctx.L('Employees', 'الموظفون')], fabLabel: ctx.L('Create account', 'إنشاء حساب'),
      rows: [
        { lead: avatar('DA'), title: 'Dev Administrator', sub: 'admin@eva-dev.test', trail: badge('primary', ctx.L('Admin', 'مسؤول'), false) + more(ctx) },
        { lead: avatar('AE'), title: ctx.L('Ahmed Employee', 'أحمد الموظف'), sub: 'employee@eva-dev.test', trail: badge('success', ctx.L('Active', 'نشط')) + more(ctx) },
        { lead: avatar('HM'), title: ctx.L('Hassan Bus Driver', 'حسن سائق الحافلة'), sub: 'busdriver@eva-dev.test', trail: badge('success', ctx.L('Active', 'نشط')) + more(ctx) },
        { lead: avatar('KT'), title: ctx.L('Karim Truck Driver', 'كريم سائق الشاحنة'), sub: 'truckdriver@eva-dev.test', trail: badge('warning', ctx.L('First sign-in', 'أول دخول'), false) + more(ctx) },
      ],
    }),
  }),

  'admin-user-sheet': (ctx) => ({
    html: screen(sheet(ctx, `${statusBar(ctx)}${topBar(ctx, ctx.L('Users', 'المستخدمون'))}<div class="content"></div>${bottomNav(ctx, 'admin', 'nav.manage')}`,
      ctx.L('Create account', 'إنشاء حساب'), `
      <div class="col" style="gap:10px"><span class="caps">${ctx.L('Role', 'الدور')}</span>${segmented([ctx.L('Employee', 'موظف'), ctx.L('Bus', 'حافلة'), ctx.L('Truck', 'شاحنة'), ctx.L('Admin', 'مسؤول')], 1)}</div>
      ${field(ctx.L('Full name', 'الاسم الكامل'), `<span style="color:hsl(var(--foreground))">${ctx.L('Youssef Kamal', 'يوسف كمال')}</span>`, true)}
      ${field(ctx.L('Email', 'البريد الإلكتروني'), `${ic(ctx, 'mail', 18)}youssef.kamal@horizon.test`)}
      <div class="row" style="gap:10px"><div class="grow">${field(ctx.L('Company', 'الشركة'), `<span class="grow" style="color:hsl(var(--foreground))">Horizon</span>${ic(ctx, 'chevron-down', 18)}`)}</div><div class="grow">${field(ctx.L('Bus', 'الحافلة'), `<span class="grow" style="color:hsl(var(--foreground))">#14</span>${ic(ctx, 'chevron-down', 18)}`)}</div></div>
      ${field(ctx.L('Licence number', 'رقم الرخصة'), 'DL-88213')}
      <div class="row" style="gap:10px"><div class="grow">${field(ctx.L('First password', 'كلمة المرور الأولى'), `${ic(ctx, 'lock', 18)}<span class="grow">Kx7#pQ2m!</span>`)}</div><button class="btn secondary sm" style="margin-top:24px;height:52px">${ic(ctx, 'sparkles', 16)}${ctx.L('Generate', 'توليد')}</button></div>
      <button class="btn primary block">${ic(ctx, 'user-plus', 18)}${ctx.L('Create account', 'إنشاء حساب')}</button>`, 790)),
  }),

  'admin-companies': (ctx) => ({
    html: manageList(ctx, {
      title: ctx.L('Companies', 'الشركات'), sub: ctx.L('2 companies', 'شركتان'), searchText: ctx.L('Search companies', 'ابحث في الشركات'),
      filters: [ctx.L('All', 'الكل'), ctx.L('Active', 'نشطة'), ctx.L('Inactive', 'غير نشطة')], fabLabel: ctx.L('Add company', 'إضافة شركة'),
      rows: [
        { lead: iconBox(ctx, 'building-2'), title: 'Horizon Ceramics', sub: ctx.L('12 employees · 2 buses · 1 truck', '12 موظفاً · حافلتان · شاحنة'), trail: badge('success', ctx.L('Active', 'نشطة')) },
        { lead: iconBox(ctx, 'building-2'), title: 'Green Valley Foods', sub: ctx.L('13 employees · 2 buses · 1 truck', '13 موظفاً · حافلتان · شاحنة'), trail: badge('success', ctx.L('Active', 'نشطة')) },
      ],
    }),
  }),

  'admin-employees': (ctx) => ({
    html: manageList(ctx, {
      title: ctx.L('Employees', 'الموظفون'), sub: ctx.L('25 employees', '25 موظفاً'), searchText: ctx.L('Search name, phone or stop', 'ابحث بالاسم أو الهاتف أو المحطة'),
      filters: [ctx.L('All', 'الكل'), 'Horizon', 'Green Valley', ctx.L('No login', 'بدون حساب')], fabLabel: ctx.L('Add employee', 'إضافة موظف'),
      rows: [
        { lead: avatar('NA'), title: ctx.L('Nour Ashraf', 'نور أشرف'), sub: ctx.L('Makram Ebeid St · Production', 'شارع مكرم عبيد · الإنتاج'), trail: ic(ctx, ctx.fwd, 18) },
        { lead: avatar('MA'), title: ctx.L('Mona Adel', 'منى عادل'), sub: ctx.L('Tayaran St · Quality', 'شارع الطيران · الجودة'), trail: ic(ctx, ctx.fwd, 18) },
        { lead: avatar('YK'), title: ctx.L('Youssef Kamal', 'يوسف كمال'), sub: ctx.L('Mostafa El Nahas · Logistics', 'مصطفى النحاس · اللوجستيات'), trail: badge('muted', ctx.L('No login', 'بدون حساب'), false) },
        { lead: avatar('SM'), title: ctx.L('Sara Magdy', 'سارة مجدي'), sub: ctx.L('Zaker Hussein · HR', 'ذاكر حسين · الموارد البشرية'), trail: ic(ctx, ctx.fwd, 18) },
      ],
    }),
  }),

  'admin-fleet': (ctx) => ({
    html: manageList(ctx, {
      title: ctx.L('Fleet', 'الأسطول'), sub: ctx.L('4 buses · 2 trucks', '4 حافلات · شاحنتان'), searchText: ctx.L('Search plate or model', 'ابحث بالرقم أو الموديل'),
      seg: [ctx.L('Buses', 'الحافلات'), ctx.L('Trucks', 'الشاحنات')], fabLabel: ctx.L('Add bus', 'إضافة حافلة'),
      rows: [
        { lead: iconBox(ctx, 'bus'), title: ctx.L('Bus #12', 'حافلة رقم 12') + ' · <bdi dir="rtl">ق ب ط 1234</bdi>', sub: ctx.L('Mercedes Tourismo · 50 seats · Hassan', 'مرسيدس توريزمو · 50 مقعد · حسن'), trail: badge('primary', ctx.L('On trip', 'في رحلة')) },
        { lead: iconBox(ctx, 'bus'), title: ctx.L('Bus #14', 'حافلة رقم 14') + ' · <bdi dir="rtl">س ع د 5521</bdi>', sub: ctx.L('King Long · 45 seats · no driver', 'كينج لونج · 45 مقعد · بدون سائق'), trail: badge('muted', ctx.L('Idle', 'متوقفة')) },
        { lead: iconBox(ctx, 'bus', 'warning'), title: ctx.L('Bus #9', 'حافلة رقم 9') + ' · <bdi dir="rtl">م ن ر 7702</bdi>', sub: ctx.L('Higer · 33 seats · maintenance', 'هايجر · 33 مقعد · صيانة'), trail: badge('warning', ctx.L('Maintenance', 'صيانة')) },
      ],
    }),
  }),

  'admin-drivers': (ctx) => ({
    html: manageList(ctx, {
      title: ctx.L('Drivers', 'السائقون'), sub: ctx.L('6 drivers', '6 سائقين'), searchText: ctx.L('Search name or licence', 'ابحث بالاسم أو الرخصة'),
      seg: [ctx.L('Bus drivers', 'سائقو الحافلات'), ctx.L('Truck drivers', 'سائقو الشاحنات')], fabLabel: ctx.L('Add driver', 'إضافة سائق'),
      rows: [
        { lead: avatar('HM'), title: ctx.L('Hassan Mahmoud', 'حسن محمود'), sub: ctx.L('Bus #12 · DL-55120', 'حافلة رقم 12 · DL-55120'), trail: badge('success', ctx.L('Active', 'نشط')) },
        { lead: avatar('OF'), title: ctx.L('Omar Farouk', 'عمر فاروق'), sub: ctx.L('Bus #14 · DL-61877', 'حافلة رقم 14 · DL-61877'), trail: badge('success', ctx.L('Active', 'نشط')) },
        { lead: avatar('TS'), title: ctx.L('Tamer Sami', 'تامر سامي'), sub: ctx.L('No vehicle · DL-40412', 'بدون مركبة · DL-40412'), trail: badge('muted', ctx.L('Inactive', 'غير نشط')) },
      ],
    }),
  }),

  'admin-trips': (ctx) => ({
    html: manageList(ctx, {
      title: ctx.L('Trips', 'الرحلات'), sub: ctx.L('Today · 3 bus trips · 2 deliveries', 'اليوم · 3 رحلات حافلة · توصيلتان'), searchText: ctx.L('Search route, bus or driver', 'ابحث بالمسار أو الحافلة أو السائق'),
      filters: [ctx.L('Today', 'اليوم'), ctx.L('Live', 'مباشرة'), ctx.L('Delayed', 'متأخرة'), ctx.L('Done', 'منتهية')], fabLabel: ctx.L('New trip', 'رحلة جديدة'),
      rows: [
        { lead: iconBox(ctx, 'bus'), title: ctx.L('Morning shift · Route A', 'وردية الصباح · المسار A'), sub: ctx.L('07:00 – 08:15 · Bus #12 · 5 workers', '07:00 – 08:15 · حافلة رقم 12 · 5 عمال'), trail: badge('primary', ctx.L('In progress', 'قيد التنفيذ')) },
        { lead: iconBox(ctx, 'bus', 'warning'), title: ctx.L('Morning shift · Route B', 'وردية الصباح · المسار B'), sub: ctx.L('07:10 – 08:20 · Bus #14 · 4 workers', '07:10 – 08:20 · حافلة رقم 14 · 4 عمال'), trail: badge('warning', ctx.L('Delayed', 'متأخرة')) },
        { lead: iconBox(ctx, 'truck'), title: ctx.L('#DL-2045 · Ring Road', '#DL-2045 · الطريق الدائري'), sub: ctx.L('06:30 – 09:10 · Truck #3', '06:30 – 09:10 · شاحنة رقم 3'), trail: badge('primary', ctx.L('On the road', 'في الطريق')) },
        { lead: iconBox(ctx, 'bus', 'success'), title: ctx.L('Night shift · Route A', 'الوردية الليلية · المسار A'), sub: ctx.L('05:30 – 06:40 · Bus #12', '05:30 – 06:40 · حافلة رقم 12'), trail: badge('success', ctx.L('Completed', 'مكتملة')) },
      ],
    }),
  }),

  'admin-maintenance': (ctx) => ({
    html: manageList(ctx, {
      title: ctx.L('Maintenance', 'الصيانة'), sub: ctx.L('1 open · 3 this month', '1 مفتوح · 3 هذا الشهر'), searchText: ctx.L('Search vehicle or issue', 'ابحث بالمركبة أو المشكلة'),
      filters: [ctx.L('Open', 'مفتوحة'), ctx.L('In progress', 'قيد التنفيذ'), ctx.L('Completed', 'مكتملة')], fabLabel: ctx.L('New request', 'طلب جديد'),
      rows: [
        { lead: iconBox(ctx, 'wrench', 'destructive'), title: ctx.L('Bus #9 · Brake pads', 'حافلة رقم 9 · تيل الفرامل'), sub: ctx.L('High priority · from report #18', 'أولوية عالية · من البلاغ #18'), trail: badge('warning', ctx.L('Pending', 'معلّق')) },
        { lead: iconBox(ctx, 'wrench', 'warning'), title: ctx.L('Truck #3 · Engine overheating', 'شاحنة رقم 3 · ارتفاع حرارة المحرك'), sub: ctx.L('Critical · today', 'حرج · اليوم'), trail: badge('primary', ctx.L('In progress', 'قيد التنفيذ')) },
        { lead: iconBox(ctx, 'wrench', 'success'), title: ctx.L('Bus #12 · Air conditioning', 'حافلة رقم 12 · التكييف'), sub: ctx.L('Medium · 2 days ago', 'متوسط · منذ يومين'), trail: badge('success', ctx.L('Completed', 'مكتمل')) },
      ],
    }),
  }),

  'admin-reports': (ctx) => ({
    html: screen(`
      ${statusBar(ctx)}
      ${pageBar(ctx, ctx.L('Reports', 'البلاغات'), ctx.L('2 open · 1 needs a reply', '2 مفتوحة · 1 يحتاج رداً'), 'sliders-horizontal')}
      <div class="content" style="gap:12px">
        ${search(ctx, ctx.L('Search reports', 'ابحث في البلاغات'))}
        ${chips([ctx.L('Open', 'مفتوحة'), ctx.L('Assigned', 'محالة'), ctx.L('Resolved', 'تم حلها'), ctx.L('All', 'الكل')])}
        ${[
          ['destructive', ctx.L('Critical', 'حرج'), ctx.L('Engine overheating', 'ارتفاع حرارة المحرك'), ctx.L('Karim Saeed · Truck #3 · 1 h ago', 'كريم سعيد · شاحنة رقم 3 · منذ ساعة'), 'warning', ctx.L('Open', 'مفتوح'), 2],
          ['warning', ctx.L('Medium', 'متوسط'), ctx.L('Air conditioning not working', 'التكييف لا يعمل'), ctx.L('Nour Ashraf · Bus #12 · today', 'نور أشرف · حافلة رقم 12 · اليوم'), 'primary', ctx.L('In progress', 'قيد التنفيذ'), 1],
          ['muted', ctx.L('Low', 'منخفض'), ctx.L('Change my pickup point', 'تغيير نقطة الركوب'), ctx.L('Mona Adel · request · 3 days', 'منى عادل · طلب · منذ 3 أيام'), 'destructive', ctx.L('Rejected', 'مرفوض'), 0],
        ].map(([pt, p, title, sub, st, s, att]) => `
          <div class="card col" style="gap:8px">
            <div class="row"><span class="label grow" style="font-size:15px">${title}</span>${badge(st, s)}</div>
            <span class="small muted">${sub}</span>
            <div class="row small muted" style="gap:12px">${badge(pt, p, false)}${att ? `<span class="row" style="gap:4px">${ic(ctx, 'paperclip', 14)}${att}</span>` : ''}<span class="grow"></span>${ic(ctx, ctx.fwd, 18)}</div>
          </div>`).join('')}
      </div>
      ${bottomNav(ctx, 'admin', 'nav.reports')}`),
  }),

  'admin-report-detail': (ctx) => ({
    html: screen(`
      ${statusBar(ctx)}
      ${topBar(ctx, ctx.L('Report #18', 'البلاغ #18'), ctx.L('Vehicle breakdown', 'عطل مركبة'), 'ellipsis-vertical')}
      <div class="content" style="gap:12px">
        <div class="card col" style="gap:10px">
          <div class="row"><h2 class="grow" style="font-size:19px">${ctx.L('Engine overheating', 'ارتفاع حرارة المحرك')}</h2>${badge('destructive', ctx.L('Critical', 'حرج'), false)}</div>
          <span class="small muted">${ctx.L('Temperature light came on near the Ring Road exit. Stopped safely on the shoulder.', 'ظهرت لمبة الحرارة قرب مخرج الطريق الدائري. توقفت بأمان على جانب الطريق.')}</span>
          <div class="row" style="gap:8px"><div class="skeleton" style="width:72px;height:56px;background:linear-gradient(135deg,#3a3f46,#1e2227)"></div><div class="skeleton" style="width:72px;height:56px;background:linear-gradient(135deg,#46413a,#27221e)"></div><div class="chip" style="height:56px">${ic(ctx, 'file-text', 16)}PDF</div></div>
          <div class="row small muted" style="gap:12px;flex-wrap:wrap"><span class="row" style="gap:4px">${ic(ctx, 'truck', 14)}${ctx.L('Truck #3', 'شاحنة رقم 3')}</span><span class="row" style="gap:4px">${ic(ctx, 'map-pin', 14)}${ctx.L('Ring Road', 'الطريق الدائري')}</span><span class="row" style="gap:4px">${ic(ctx, 'user', 14)}${ctx.L('Karim Saeed', 'كريم سعيد')}</span></div>
        </div>
        <div class="row" style="gap:10px"><div class="grow">${field(ctx.L('Status', 'الحالة'), `<span class="grow" style="color:hsl(var(--foreground))">${ctx.L('Assigned', 'محال')}</span>${ic(ctx, 'chevron-down', 18)}`)}</div><div class="grow">${field(ctx.L('Assigned to', 'محال إلى'), `<span class="grow" style="color:hsl(var(--foreground))">${ctx.L('Me', 'أنا')}</span>${ic(ctx, 'chevron-down', 18)}`)}</div></div>
        <div class="card"><div class="timeline">${[
          [ctx.L('Comment', 'تعليق'), ctx.L('Tow truck on the way, ETA 30 min.', 'الونش في الطريق، يصل خلال 30 دقيقة.'), ctx.L('Admin · 10 min', 'المسؤول · منذ 10 د')],
          [ctx.L('Open → Assigned', 'مفتوح ← محال'), '', ctx.L('Admin · 40 min', 'المسؤول · منذ 40 د')],
          [ctx.L('Created', 'تم الإنشاء'), ctx.L('Maintenance request opened', 'تم فتح طلب صيانة'), ctx.L('Karim · 1 h', 'كريم · منذ ساعة')],
        ].map(([a, b, c], i, arr) => `<div class="item"><div class="rail"><i></i>${i < arr.length - 1 ? '<b></b>' : ''}</div><div class="col" style="gap:2px;padding-bottom:14px"><span class="label">${a}</span>${b ? `<span class="small">${b}</span>` : ''}<span class="small muted">${c}</span></div></div>`).join('')}</div></div>
      </div>
      <div class="row" style="padding:10px 12px 34px;gap:8px;border-top:1px solid hsl(var(--border));background:hsl(var(--nav))">
        <div class="input grow" style="height:48px;border-radius:99px">${ctx.L('Add a comment…', 'أضف تعليقاً…')}</div>
        <div class="icon-btn" style="width:48px;height:48px;border-radius:99px;background:hsl(var(--primary));color:hsl(var(--primary-foreground))">${ic(ctx, 'send', 20).replace('<svg', ctx.lang === 'ar' ? '<svg style="transform:scaleX(-1)"' : '<svg')}</div>
      </div>
      <div class="home-indicator"></div>`),
  }),

  'admin-analytics': (ctx) => ({
    html: screen(`
      ${statusBar(ctx)}
      ${topBar(ctx, ctx.L('Analytics', 'التحليلات'), ctx.L('Last 7 days', 'آخر 7 أيام'))}
      <div class="content" style="gap:12px">
        ${segmented([ctx.L('7 days', '7 أيام'), ctx.L('30 days', '30 يوماً'), ctx.L('90 days', '90 يوماً')])}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          ${stat(ctx, 'gauge', '94%', ctx.L('On-time trips', 'رحلات في الموعد'), 'success')}
          ${stat(ctx, 'clock', '6.2', ctx.L('Avg delay (min)', 'متوسط التأخير (د)'), 'warning')}
        </div>
        <div class="card col" style="gap:14px"><div class="row"><span class="label grow">${ctx.L('Trips per day', 'الرحلات يومياً')}</span><span class="small" style="color:hsl(var(--success-text))">${ic(ctx, 'trending-up', 14)} +12%</span></div>
          <div class="bars">${[[ctx.L('Sat', 'سبت'), 60], [ctx.L('Sun', 'أحد'), 85], [ctx.L('Mon', 'اثنين'), 70], [ctx.L('Tue', 'ثلاثاء'), 92], [ctx.L('Wed', 'أربعاء'), 78], [ctx.L('Thu', 'خميس'), 64], [ctx.L('Fri', 'جمعة'), 20]].map(([d, h]) => `<div><i style="height:${h}%"></i><span>${d}</span></div>`).join('')}</div></div>
        <div class="card col" style="gap:10px"><span class="label">${ctx.L('Report statistics', 'إحصائيات البلاغات')}</span>
          ${[[ctx.L('Employee request', 'طلب موظف'), 62, 'primary'], [ctx.L('Vehicle breakdown', 'عطل مركبة'), 25, 'destructive'], [ctx.L('Operational', 'تشغيلي'), 13, 'warning']].map(([l, v, t]) => `<div class="col" style="gap:4px"><div class="row small"><span class="grow">${l}</span><span class="muted">${v}%</span></div><div class="progress"><i style="width:${v}%;background:hsl(var(--${t}))"></i></div></div>`).join('')}
        </div>
      </div>
      ${bottomNav(ctx, 'admin', 'nav.more')}`),
  }),
};
