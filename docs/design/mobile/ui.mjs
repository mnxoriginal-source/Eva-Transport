// Shared building blocks for the mobile mockups.
// ctx: { t(key, vars), L(en, ar), d({en, ar}), icon(name), lang, theme, fwd, back }

export const ic = (ctx, name, size) => size
  ? ctx.icon(name).replace('<svg', `<svg style="width:${size}px;height:${size}px;flex:none"`)
  : ctx.icon(name);

export const statusBar = (ctx) => `
  <div class="statusbar"><span>9:41</span><span class="icons">${ctx.icon('signal')}${ctx.icon('wifi')}${ctx.icon('battery-full')}</span></div>`;

export const NAV = {
  worker: [['nav.home', 'house'], ['nav.map', 'map-pin'], ['nav.messages', 'message-square'], ['nav.alerts', 'bell'], ['nav.report', 'triangle-alert']],
  bus: [['nav.home', 'house'], ['nav.route', 'navigation'], ['nav.workers', 'users'], ['nav.reports', 'file-text'], ['nav.messages', 'message-square']],
  truck: [['nav.home', 'house'], ['nav.deliveries', 'package'], ['nav.route', 'navigation'], ['nav.reports', 'file-text'], ['nav.messages', 'message-square']],
  admin: [['nav.dashboard', 'layout-grid'], ['nav.map', 'map-pin'], ['nav.manage', 'users'], ['nav.reports', 'file-text'], ['nav.more', 'ellipsis']],
};

export const bottomNav = (ctx, role, active) => `
  <nav class="bottomnav">${NAV[role].map(([key, icon]) => `
    <a class="${key === active ? 'active' : ''}"><span class="pill">${ctx.icon(icon)}</span>${ctx.t(key)}</a>`).join('')}
  </nav><div class="home-indicator"></div>`;

/** Main app bar: logo, title + subtitle, bell (with optional count). */
export const appBar = (ctx, title, sub, badge = 0) => `
  <header class="appbar">
    <div class="logo"><img src="LOGO"></div>
    <div class="title"><h1>${title}</h1>${sub ? `<div class="sub">${sub}</div>` : ''}</div>
    <div class="icon-btn">${ctx.icon('bell')}${badge ? `<span class="dot">${badge}</span>` : ''}</div>
  </header>`;

/** Secondary screen header: back arrow, title, optional trailing action icon. */
export const topBar = (ctx, title, sub = '', action = '') => `
  <header class="appbar">
    <div class="icon-btn">${ctx.icon(ctx.back)}</div>
    <div class="title"><h1 style="font-size:20px">${title}</h1>${sub ? `<div class="sub">${sub}</div>` : ''}</div>
    ${action ? `<div class="icon-btn">${ctx.icon(action)}</div>` : ''}
  </header>`;

/** Tab-level header without logo (title + action). */
export const pageBar = (ctx, title, sub = '', action = '') => `
  <header class="appbar">
    <div class="title"><h1>${title}</h1>${sub ? `<div class="sub">${sub}</div>` : ''}</div>
    ${action ? `<div class="icon-btn">${ctx.icon(action)}</div>` : ''}
  </header>`;

export const search = (ctx, placeholder) => `
  <div class="input" style="height:48px">${ic(ctx, 'search', 18)}<span class="grow">${placeholder}</span>${ic(ctx, 'sliders-horizontal', 18)}</div>`;

export const chips = (items, activeIndex = 0) => `
  <div class="row" style="gap:8px; overflow:hidden">${items.map((c, i) => `
    <span class="fchip ${i === activeIndex ? 'on' : ''}">${c}</span>`).join('')}</div>`;

export const segmented = (items, activeIndex = 0) => `
  <div class="seg">${items.map((c, i) => `<span class="${i === activeIndex ? 'on' : ''}">${c}</span>`).join('')}</div>`;

export const badge = (tone, text, dot = true) => `<span class="badge ${tone}">${dot ? '<span class="b"></span>' : ''}${text}</span>`;

/** One list row: leading (icon box or avatar), title, subtitle, trailing html. */
export const listRow = ({ lead = '', title, sub = '', trail = '', first = false }) => `
  <div class="row" style="padding:12px 0;${first ? '' : 'border-top:1px solid hsl(var(--border))'}">
    ${lead}<div class="col grow" style="gap:2px"><span class="label">${title}</span>${sub ? `<span class="small muted">${sub}</span>` : ''}</div>${trail}
  </div>`;

export const listCard = (rows) => `<div class="card" style="padding:4px 16px">${rows.map((r, i) => listRow({ ...r, first: i === 0 })).join('')}</div>`;

export const iconBox = (ctx, name, tone = '') => `<div class="ibox ${tone}">${ctx.icon(name)}</div>`;
export const avatar = (initials, size = 40) => `<div class="avatar" style="width:${size}px;height:${size}px">${initials}</div>`;

export const fab = (ctx, icon = 'plus', label = '') => `
  <div class="fab">${ic(ctx, icon, 22)}${label ? `<span>${label}</span>` : ''}</div>`;

/** Bottom sheet over a dimmed background screen. `under` is html for the screen behind it. */
export const sheet = (ctx, under, title, body, height) => `
  ${under}
  <div class="sheet-scrim"></div>
  <div class="sheet" ${height ? `style="height:${height}px"` : ''}>
    <div class="grab"></div>
    <div class="row"><h2 class="grow" style="font-size:20px;line-height:28px">${title}</h2><div class="icon-btn" style="width:36px;height:36px">${ic(ctx, 'x', 18)}</div></div>
    ${body}
  </div>`;

export const field = (label, inner, focus = false) => `
  <div class="field"><span class="caps">${label}</span><div class="input ${focus ? 'focus' : ''}">${inner}</div></div>`;

export const textarea = (label, text, muted = true) => `
  <div class="field"><span class="caps">${label}</span>
  <div class="input" style="height:96px;align-items:flex-start;padding-top:14px;${muted ? '' : 'color:hsl(var(--foreground))'}">${text}</div></div>`;

export const stat = (ctx, icon, value, label, tone = '', trend = '') => `
  <div class="card col" style="gap:8px;padding:14px">
    <div class="row" style="justify-content:space-between">${iconBox(ctx, icon, tone)}${trend ? `<span class="small" style="color:hsl(var(--success-text));font-weight:600">${trend}</span>` : ''}</div>
    <span class="value">${value}</span><span class="small muted">${label}</span>
  </div>`;

export const screen = (inner, extraClass = '') => `<div class="screen ${extraClass}">${inner}</div>`;
