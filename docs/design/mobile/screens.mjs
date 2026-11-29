// Mobile screens (390x844). Each screen is a function (ctx) => { html, maps? }.
// ctx: { t(key, vars), d(obj) for {en, ar} data, icon(name), lang, theme }
import { data } from './texts.mjs';

const statusBar = ({ icon }) => `
  <div class="statusbar"><span>9:41</span><span class="icons">${icon('signal')}${icon('wifi')}${icon('battery-full')}</span></div>`;

const bottomNav = (ctx, items, active) => `
  <nav class="bottomnav">${items.map(([key, ic]) => `
    <a class="${key === active ? 'active' : ''}"><span class="pill">${ctx.icon(ic)}</span>${ctx.t(key)}</a>`).join('')}
  </nav><div class="home-indicator"></div>`;

const appBar = (ctx, title, sub, badge = 0) => `
  <header class="appbar">
    <div class="logo"><img src="LOGO"></div>
    <div class="title"><h1>${title}</h1>${sub ? `<div class="sub">${sub}</div>` : ''}</div>
    <div class="icon-btn">${ctx.icon('bell')}${badge ? `<span class="dot">${badge}</span>` : ''}</div>
  </header>`;

export const NAV = {
  worker: [['nav.home', 'house'], ['nav.map', 'map-pin'], ['nav.messages', 'message-square'], ['nav.alerts', 'bell'], ['nav.report', 'triangle-alert']],
  bus: [['nav.home', 'house'], ['nav.route', 'navigation'], ['nav.workers', 'users'], ['nav.reports', 'file-text'], ['nav.messages', 'message-square']],
};

export const screens = {
  // ───────── Shared: sign in ─────────
  'shared-signin': (ctx) => ({
    html: `
    <div class="screen">
      ${statusBar(ctx)}
      <div class="row" style="justify-content:flex-end; padding:4px 16px; gap:8px">
        <div class="chip">${ctx.icon('globe')}${ctx.lang === 'ar' ? 'EN' : 'عربي'}</div>
        <div class="icon-btn">${ctx.icon(ctx.theme === 'dark' ? 'sun' : 'moon')}</div>
      </div>
      <div class="content" style="padding:24px 24px; gap:28px">
        <div class="col" style="gap:16px">
          <div class="logo" style="width:72px;height:72px;border-radius:20px"><img src="LOGO"></div>
          <div class="col" style="gap:6px">
            <span class="muted">${ctx.t('auth.welcome')}</span>
            <h1 style="font-size:34px;line-height:40px">${ctx.t('auth.signin')}</h1>
            <div style="width:40px;height:3px;border-radius:99px;background:hsl(var(--primary))"></div>
          </div>
        </div>
        <div class="col" style="gap:18px">
          <div class="field"><span class="caps">${ctx.t('auth.email')}</span>
            <div class="input focus">${ctx.icon('mail')}<span>name@company.com</span></div></div>
          <div class="field"><span class="caps">${ctx.t('auth.password')}</span>
            <div class="input">${ctx.icon('lock')}<span class="grow">••••••••••</span>${ctx.icon('eye')}</div></div>
          <span class="small muted">${ctx.t('auth.askAdmin')}</span>
        </div>
        <button class="btn primary block">${ctx.t('auth.signin')}${ctx.icon(ctx.lang === 'ar' ? 'chevron-left' : 'chevron-right')}</button>
        <div class="row small muted" style="align-items:flex-start">${ctx.icon('user').replace('<svg', '<svg style="width:16px;height:16px;flex:none"')}<span>${ctx.t('auth.noSignup')}</span></div>
      </div>
      <div class="small muted" style="text-align:center;padding-bottom:28px">${ctx.t('fleet.system')}</div>
      <div class="home-indicator"></div>
    </div>`,
  }),

  // ───────── Employee: home ─────────
  'employee-home': (ctx) => ({
    html: `
    <div class="screen">
      ${statusBar(ctx)}
      ${appBar(ctx, ctx.t('greet.morning'), ctx.t('role.worker') + ' · EVA Dev Company', 3)}
      <div class="content">
        <div class="card" style="background:linear-gradient(135deg, hsl(var(--primary) / 0.18), hsl(var(--card))); border-color:hsl(var(--primary) / 0.35)">
          <div class="row">
            <div class="ibox">${ctx.icon('bus')}</div>
            <div class="col grow"><span class="label" style="font-size:16px">${ctx.t('eta.arrivesIn', { min: 6 })}</span>
              <span class="row small muted" style="gap:6px"><span class="pulse"></span>${ctx.t('eta.live')}</span></div>
          </div>
          <div class="progress" style="margin-top:14px"><i style="width:72%"></i></div>
        </div>
        <div id="map1" class="map" style="height:168px"></div>
        <div class="card col" style="gap:12px">
          <div class="row"><span class="caps grow">${ctx.t('worker.nextbus')}</span><span class="badge warning"><span class="b"></span>${ctx.t('status.waiting')}</span></div>
          <div class="row"><div class="col grow"><span class="small muted">${ctx.t('worker.eta')}</span><span class="value" style="font-size:22px">07:20</span></div>
            <div class="col grow"><span class="small muted">${ctx.t('worker.stop')}</span><span class="label">${ctx.d(data.stop)}</span></div></div>
          <div class="divider"></div>
          <div class="row"><div class="avatar">HM</div><div class="col grow"><span class="label">${ctx.d(data.driver)}</span><span class="small muted">${ctx.d(data.plate)}</span></div>
            <div class="icon-btn" style="background:hsl(var(--success) / 0.15);color:hsl(var(--success-text))">${ctx.icon('phone')}</div>
            <div class="icon-btn">${ctx.icon('message-square')}</div></div>
        </div>
        <div class="col" style="gap:8px"><span class="caps">${ctx.t('quick.title')}</span>
          <div class="row" style="gap:8px"><div class="chip grow">${ctx.icon('clock')}${ctx.t('quick.late')}</div><div class="chip grow">${ctx.icon('hand')}${ctx.t('quick.stop')}</div></div>
        </div>
      </div>
      ${bottomNav(ctx, NAV.worker, 'nav.home')}
    </div>`,
    maps: [{ id: 'map1', center: [30.0650, 31.3335], zoom: 13.6, route: [[30.0745, 31.3205], [30.0700, 31.3290], [30.0596, 31.3392]],
      markers: [{ at: [30.0700, 31.3290], kind: 'bus' }, { at: [30.0596, 31.3392], kind: 'me' }] }],
  }),

  // ───────── Bus driver: home ─────────
  'busdriver-home': (ctx) => ({
    html: `
    <div class="screen">
      ${statusBar(ctx)}
      ${appBar(ctx, ctx.t('greet.driver'), ctx.t('role.bus') + ' · ' + ctx.d(data.plate), 1)}
      <div class="content">
        <div class="card col" style="gap:14px">
          <div class="row"><div class="col grow"><span class="caps">${ctx.t('trip.today')}</span><span class="label" style="font-size:16px">${ctx.t('trip.route')}</span><span class="small muted">${ctx.t('trip.time')}</span></div>
            <span class="badge primary"><span class="b"></span>${ctx.t('trip.inprogress')}</span></div>
          <div class="col" style="gap:6px"><div class="row small"><span class="grow muted">${ctx.t('bus.progress')}</span><span>3 / 5 · ${ctx.t('bus.stops')}: 2</span></div><div class="progress"><i style="width:60%"></i></div></div>
          <div class="row small" style="gap:8px;padding:10px 12px;border-radius:12px;background:hsl(var(--primary) / 0.1);color:hsl(var(--primary-text))">${ctx.icon('navigation').replace('<svg', '<svg style="width:16px;height:16px"')}<span class="label" style="font-size:13px">${ctx.t('eta.nextStop', { stop: ctx.d(data.stop2), min: 4 })}</span></div>
          <div class="row" style="gap:10px"><button class="btn warning grow">${ctx.icon('clock')}${ctx.t('trip.delay')}</button><button class="btn primary grow">${ctx.icon('flag')}${ctx.t('trip.finish')}</button></div>
        </div>
        <div class="card row">
          <div class="ibox success">${ctx.icon('satellite-dish')}</div>
          <div class="col grow"><span class="label">${ctx.t('gps.sharing')}</span><span class="small muted">${ctx.t('gps.lastSent')}</span></div>
          <div class="toggle on"></div>
        </div>
        <div class="card col" style="gap:4px;padding-bottom:8px">
          <div class="row" style="margin-bottom:6px"><span class="caps grow">${ctx.t('bus.picklist')}</span><span class="small" style="color:hsl(var(--primary-text));font-weight:600">${ctx.t('common.seeAll')}</span></div>
          ${data.workers.map((w, i) => `
          <div class="row" style="padding:8px 0;${i ? 'border-top:1px solid hsl(var(--border))' : ''}">
            <div class="avatar" style="width:36px;height:36px;font-size:13px">${w.order}</div>
            <div class="col grow" style="gap:0"><span class="label">${ctx.d(w)}</span><span class="small muted">${ctx.d(w.stop)}</span></div>
            ${w.status === 'waiting' ? `<div class="icon-btn" style="background:hsl(var(--success) / 0.15);color:hsl(var(--success-text))">${ctx.icon('check')}</div><div class="icon-btn" style="background:hsl(var(--destructive) / 0.12);color:hsl(var(--destructive-text))">${ctx.icon('user-x')}</div>`
              : w.status === 'pickedup' ? `<span class="badge success">${ctx.icon('circle-check').replace('<svg', '<svg style="width:14px;height:14px"')}${ctx.t('status.pickedup')}</span>`
              : `<span class="badge destructive">${ctx.icon('circle-x').replace('<svg', '<svg style="width:14px;height:14px"')}${ctx.t('status.absent')}</span>`}
          </div>`).join('')}
        </div>
      </div>
      ${bottomNav(ctx, NAV.bus, 'nav.home')}
    </div>`,
  }),
};
