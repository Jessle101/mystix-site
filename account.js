// Accounts: the same ones as in Witches and Wizards (Supabase). Both values are public by design.
// Never put a secret key or a password in this file.
const MX = (() => {
  const URL_ = 'https://swqddtrgnvhjjuehucfh.supabase.co', KEY = 'sb_publishable_HVFoKe3kvL4MPWFCxslU6Q_RAn8czWN';
  const STORE = 'mystix-account', now = () => Date.now() / 1000 | 0;
  // a login ends after 7 days when "keep me signed in" was ticked, otherwise when the browser closes: then this cookie is gone
  const OPEN = STORE + '-open=1', live = u => !!u && (u.until ? u.until > now() : document.cookie.includes(OPEN));
  const read = () => { try { const u = JSON.parse(localStorage.getItem(STORE)); if (live(u)) return u; if (u) localStorage.removeItem(STORE); } catch {} return null; };
  const keep = u => { if (u && !u.until) document.cookie = OPEN + '; path=/; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : ''); try { u ? localStorage.setItem(STORE, JSON.stringify(u)) : localStorage.removeItem(STORE); } catch {} user = u; };
  let user = read(), renewing = null;

  async function req(path, body, { token, method = 'POST' } = {}) {
    const c = new AbortController, t = setTimeout(() => c.abort(), 15000);
    try {
      const r = await fetch(URL_ + path, { method, signal: c.signal, body: method === 'GET' ? undefined : JSON.stringify(body || {}),
        headers: { apikey: KEY, 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) } });
      let d = null; try { d = JSON.parse(await r.text()); } catch {}
      return { ok: r.ok, status: r.status, d, code: d?.error_code || d?.code || '' };
    } catch { return { ok: false, status: 0, d: null, code: 'offline' }; } finally { clearTimeout(t); }
  }
  // a login lasts an hour and renews itself. Tabs take turns, because each renewal works only once
  async function renew() {
    user = read(); if (!user) return null;
    if (user.exp - 60 > now()) return user.at;
    const r = await req('/auth/v1/token?grant_type=refresh_token', { refresh_token: user.rt });
    if (r.ok && r.d?.access_token) { keep({ ...user, ...grab(r.d) }); return user.at; }
    if ([400, 401, 403].includes(r.status)) ended('Your log-in here has ended. That happens when your account logs in on another device or browser, or when its password changes.');
    return null;
  }
  function token() {
    if (user && !live(user)) { keep(null); draw(); dispatchEvent(new Event('mx-account')); }
    if (user && user.exp - 60 > now()) return user.at;
    if (!user) return null;
    return renewing ||= (navigator.locks ? navigator.locks.request(STORE, renew) : renew()).finally(() => renewing = null);
  }
  // sign-up, login and emails go through this. When the server has a captcha key (mx_captcha), check.html shows Cloudflare's check in a small window first
  async function auth(path, body) {
    const t = await human(); return t ? req(path, { ...body, gotrue_meta_security: { captcha_token: t } }) : t === '' ? req(path, body) : { ok: false, status: 0, d: null, code: 'captcha_failed' };
  }
  // Cloudflare's check. Answers with its token, '' when it is off or did not load, null when it was cancelled
  async function human() {
    const k = await rpc('mx_captcha'); if (!k.ok || !k.d) return '';
    return new Promise(done => {
      const d = document.createElement('dialog'), p = document.createElement('p'), i = document.createElement('iframe'), b = document.createElement('button'); d.className = 'sure'; p.textContent = 'One quick check that you are human.'; i.src = 'check.html'; i.title = 'Security check'; i.className = 'check'; b.className = 'link'; b.type = 'button'; b.textContent = 'Cancel';
      const hear = e => { if (e.source === i.contentWindow && e.origin === location.origin && e.data?.t === 'mystix-check') e.data.here ? clearTimeout(late) : end(e.data.token || ''); }, late = setTimeout(() => end(''), 8000), end = v => { clearTimeout(late); removeEventListener('message', hear); d.remove(); done(v); };
      addEventListener('message', hear); b.onclick = () => end(null); d.addEventListener('cancel', () => end(null)); d.append(p, i, b); document.body.append(d); d.showModal();
    });
  }
  const grab = d => ({ at: d.access_token, rt: d.refresh_token, exp: now() + (d.expires_in || 3600) });
  const rpc = (f, b, token) => req('/rest/v1/rpc/' + f, b, { token });

  // the round icon. pic: 1 to 7 is a boss, a word is one from an achievement, data: is an uploaded one, empty means letters: the first letters of a name with two words, otherwise its first two letters
  function face(pic = user.pic, name = user?.name, dot = true) {
    const i = document.createElement('span'), w = name.trim().split(/\s+/).map(x => [...x]);
    i.className = 'face'; i.setAttribute('aria-hidden', 'true'); if (dot && user) { i.dataset.n = name; if (states.has(name)) i.dataset.st = states.get(name); ring(); }
    if (/^([1-7]$|[a-z]{4,24}$|data:image\/)/.test(pic || '')) { const m = new Image; m.alt = ''; m.src = pic.startsWith('data:') ? pic : `pics/${pic}.png`; i.append(m); return i; }
    i.textContent = (w[1] ? w[0][0] + w[1][0] : w[0].slice(0, 2).join('')).toUpperCase(); return i;
  }
  // the buttons at the top of every page
  function draw() {
    const box = document.getElementById('acct'); if (!box) return;
    const link = (t, h) => { const a = document.createElement('a'); a.textContent = t; a.href = 'account.html#' + h; return a; };
    if (!user) return box.replaceChildren(link('Register', 'register'), link('Log In', 'login'));
    const n = link('', 'profile'), b = document.createElement('button');
    n.className = 'me'; n.title = 'Your profile'; n.setAttribute('aria-label', `Your profile, ${user.name}`); n.append(face()); b.textContent = 'Log Out'; b.onclick = leave; box.replaceChildren(...(user.team && !document.body.dataset.admin ? [Object.assign(link('Admin', ''), { href: 'admin.html' })] : []), n, b);
  }
  // One website log-in for each account. Every open page says it is here, and a log-in on another device or browser ends this one (mx_sit in presence.sql)
  let hot = Date.now(), sitting = null; for (const t of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart']) addEventListener(t, () => { hot = Date.now(); }, { passive: true, capture: true });
  function ended(text) { keep(null); draw(); dispatchEvent(new Event('mx-account')); if (!document.querySelector('dialog.ended')) { sure('You were logged out', text, 'OK', ''); document.body.lastElementChild.classList.add('ended'); } }
  async function sit() {
    const k = await token(); if (!k) return; const n = user?.name, r = await rpc('mx_sit', { p_kind: 'site', p_idle: Math.round((Date.now() - hot) / 1000) }, k);
    if (!r.ok || !r.d || user?.at !== k) return;
    if (r.d.state === 'out') { if (read()?.at === k) ended(r.d.why === 'idle' ? 'You were away for more than a day, so your log-in ended. Log in to carry on.' : 'Your account logged in on another device or browser. Only one website log-in works at a time. If that was not you, change your password.'); return; }
    states.set(n, r.d.show); dots();
  }
  const sat = () => sitting ||= sit().finally(() => sitting = null);
  // the circle on a profile picture: on, idle, or neither
  const states = new Map; let ringing = 0;
  const dots = () => document.querySelectorAll('.face[data-n]').forEach(f => { const s = states.get(f.dataset.n); if (s !== undefined) f.dataset.st = s; });
  const ring = () => ringing ||= setTimeout(async () => {
    if (sitting) await sitting; const k = await token(), L = [...new Set([...document.querySelectorAll('.face[data-n]')].map(f => f.dataset.n))].slice(0, 100); ringing = 0; if (!k || !L.length) return;
    const r = await rpc('mx_states', { p_names: L }, k); if (r.ok && r.d) { for (const n of L) states.set(n, r.d[n] || ''); dots(); }
  }, 60);
  async function enter(s, until = 0) {
    const c = await rpc('mx_sit', { p_kind: 'site', p_new: true }, s.access_token); if (!c.ok || c.d?.state !== 'ok') return false;
    const r = await rpc('mx_me', { p_game: 'witches-and-wizards' }, s.access_token);
    if (!r.ok || !r.d) return false;
    keep({ name: r.d.name, pic: r.d.pic, team: r.d.team, until, ...grab(s) }); draw(); return true;
  }
  async function leave() {
    const t = user?.at; keep(null); draw(); dispatchEvent(new Event('mx-account'));
    if (t) await req('/auth/v1/logout?scope=local', {}, { token: t });
  }
  addEventListener('storage', e => { if (e.key === STORE || e.key === null) { user = read(); draw(); dispatchEvent(new Event('mx-account')); } });
  const SAY = { captcha_failed: 'The security check did not finish. Please try again.', same_password: 'That is already your password.', email_exists: 'Another account already uses that email.', offline: 'No connection. Check your internet and try again.', invalid_credentials: 'Wrong email or password.', otp_expired: 'That code is wrong or too old. Check it, or send a new one.',
    over_email_send_rate_limit: 'An email was just sent. Wait a minute, then try again.', over_request_rate_limit: 'Too many tries. Wait a few minutes, then try again.',
    weak_password: 'That password is not strong enough. Use 8 characters or more, with a small letter, a capital letter, a number and a symbol.',
    email_address_invalid: 'That email address does not work. Check it for typos.', validation_failed: 'That email address does not work. Check it for typos.',
    user_banned: 'This account is blocked.', signup_disabled: 'New accounts are closed right now.' };
  // the mail service is down: the server answers 500 with "Error sending ..."
  const noMail = r => r.status >= 500 && /sending|email/i.test(String(r.d?.msg || r.d?.message || ''));
  const why = r => SAY[r.code] || (noMail(r) ? 'The email could not be sent. That is a problem on our side, not with your address. Please try again later.' : '') || (r.status === 429 ? SAY.over_request_rate_limit : 'Something went wrong. Please try again in a moment.');
  // flairs: the coloured tags. The names here match flairs.sql
  const FLAIRS = { vip: 'VIP', new: 'New!', winner: 'Winner', p1: 'Prestige 1', p2: 'Prestige 2', p3: 'Prestige 3', collector: 'Collector', wild: 'Wild ASF!', stargazer: "Stargazer", intothevoid: "Voidwalker", unstoppable: "Unstoppable", bossofbosses: "Boss of Bosses", extrememeasures: "Extreme", jackofalltrades: "Jack of All", masterstrategist: "Master Strategist", abovedog: "Abovedog", whosthefinalboss: "Final Boss", enlightened: "Enlightened", medalist: "Medalist", flawless: "Flawless", finalefury: "Finale Fury", laststanding: "Last One Standing", grandduelist: "Grand Duelist", top1: '#1 🏆', top2: '#2 🥈', top3: '#3 🥉', dev: 'Mystix Developer' };
  const tag = f => { if (!Object.hasOwn(FLAIRS, f || '')) return null; const s = document.createElement('span'); s.className = 'flair f-' + f; s.textContent = `[${FLAIRS[f]}]`; return s; };
  const tags = s => String(s || '').split(' ').map(tag).filter(Boolean);
  // name colours: the same as in the game (WARES.name there, names.sql on the server). Parchment stays the normal text colour here
  const INKS = { plain: 'Parchment', black: 'Black', white: 'White', red: 'Red', darkblue: 'Dark Blue', yellow: 'Yellow', orange: 'Orange', teal: 'Teal', purple: 'Purple', lightblue: 'Light Blue', lightred: 'Light Red', cyan: 'Cyan', pink: 'Pink', green: 'Green', lime: 'Lime', magenta: 'Magenta', peach: 'Peach', lavender: 'Lavender', brown: 'Brown', gray: 'Gray',
    ruby: 'Ruby', jade: 'Jade', azure: 'Azure', violet: 'Violet', frost: 'Frostbite', gold: 'Gilded', flame: 'Living Flame', rainbow: 'Prismatic', stars: 'Stardust', steel: 'Legion Steel', candle: 'Candlelight', ghost: 'Ghost Ink', mythic: 'Mythic', podium: 'Podium Gold', crystal: 'Clear Crystal', inferno: 'Inferno', bronzed: 'Battle Bronze', duelist: 'Crossed Blades' };
  const inks = new Map, waiting = new Map; let asking = 0;
  const dye = (el, k) => { el.className = el.className.replace(/\s*\bnc(-\w+)?\b/g, '').trim(); if (Object.hasOwn(INKS, k || '')) el.classList.add('nc', 'nc-' + k); return el; };
  // colours an element that shows a player's name, once the server has answered. All names of a moment are asked for together
  function paint(el, name) {
    const k = name.toLowerCase(); if (inks.has(k)) return dye(el, inks.get(k));
    waiting.set(k, [...(waiting.get(k) || []), el]); asking ||= setTimeout(ask, 30); return el;
  }
  async function ask() {
    asking = 0; const L = [...waiting].slice(0, 100); L.forEach(([k]) => waiting.delete(k)); if (waiting.size) asking = setTimeout(ask, 30);
    const r = await rpc('mx_inks', { p_names: L.map(x => x[0]) }); if (!r.ok || !r.d) return;
    for (const [k, els] of L) { inks.set(k, r.d[k] || ''); els.forEach(e => dye(e, r.d[k])); }
  }
  const setInk = (name, k) => inks.set(name.toLowerCase(), k);
  // a question in a window. Answers with true or false. fields: extra lines inside, and then it answers with what read() gives
  function sure(title, text, yes = 'Yes', no = 'Cancel', fields, read) {
    return new Promise(done => {
      const d = document.createElement('dialog'), h = document.createElement('p'), b = document.createElement('b'), p = document.createElement('p'), f = document.createElement('form'), y = document.createElement('button'), n = document.createElement('button');
      d.className = 'sure'; b.textContent = title; h.append(b); p.textContent = text; f.method = 'dialog'; y.className = 'go'; y.value = 'yes'; y.textContent = yes; n.className = 'link'; n.value = ''; n.textContent = no;
      f.append(...(fields || []), y, ...(no ? [n] : [])); d.append(h, p, f); document.body.append(d);
      d.addEventListener('close', () => { const ok = d.returnValue === 'yes', v = ok && read ? read() : ok; d.remove(); done(v); }); d.showModal(); y.focus();
    });
  }
  // how long: days, hours, minutes and seconds, typed as numbers. Answers with seconds
  function span(title, yes) {
    const w = document.createElement('div'), L = [['Days', 0, 86400], ['Hours', 0, 3600], ['Minutes', 15, 60], ['Seconds', 0, 1]].map(([t, v, k]) => { const l = document.createElement('label'), i = document.createElement('input'); i.inputMode = 'numeric'; i.maxLength = 4; i.value = v; i.oninput = () => i.value = i.value.replace(/\D/g, ''); l.append(t, i); w.append(l); return [i, k]; });
    w.className = 'span'; return sure(title, 'For how long?', yes, 'Cancel', [w], () => L.reduce((a, [i, k]) => a + (+i.value || 0) * k, 0));
  }
  const long = s => [['day', 86400], ['hour', 3600], ['minute', 60], ['second', 1]].map(([n, k]) => { const v = Math.floor(s / k); s %= k; return v ? `${v} ${n}${v > 1 ? 's' : ''}` : ''; }).filter(Boolean).join(' ');
  const left = t => { let s = Math.max(0, Math.ceil((new Date(t) - Date.now()) / 1000)); const d = Math.floor(s / 86400), h = Math.floor((s %= 86400) / 3600), m = Math.floor((s %= 3600) / 60); return `${d ? d + 'd ' : ''}${d || h ? h + 'h ' : ''}${m}m ${s % 60}s`; };
  const when = t => new Date(t).toDateString() === new Date().toDateString() ? new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : new Date(t).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  // a player's name that opens their profile in a new tab
  const who = name => { const b = document.createElement('b'), a = document.createElement('a'); a.className = 'who'; a.textContent = name; a.href = 'account.html?player=' + encodeURIComponent(name); a.target = '_blank'; a.rel = 'noopener'; a.title = `See ${name}'s profile`; b.append(paint(a, name)); return b; };
  const wear = pic => { keep({ ...user, pic }); draw(); };
  const setState = (name, st) => { states.set(name, st); dots(); };
  draw(); sat(); setInterval(() => { sat(); if (!document.hidden) ring(); }, 30000); document.addEventListener('visibilitychange', () => { if (document.hidden) return; hot = Date.now(); sat(); });
  return { url: URL_, human, setState, req, auth, rpc, token, enter, face, wear, INKS, dye, paint, setInk, FLAIRS, tag, tags, who, why, noMail, sure, span, long, left, when, now, get user() { return user; } };
})();
