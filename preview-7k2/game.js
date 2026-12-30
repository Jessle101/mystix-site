// The game loads when the player presses Play.
const GAME = 'witches-and-wizards', el = id => document.getElementById(id);
const view = el('game'), HOME = [...view.children], PLAY = el('start'), PICK = el('pick'), NAME_ = el('myname'), FROM = new URL(view.dataset.src).origin;
let mode = '', frame = null, as = '', tick = 0;   // mode: open (logged out here), login or guest

function start(how) {
  if (frame) return;
  mode = how; as = how === 'login' ? MX.user.name : ''; frame = document.createElement('iframe');
  frame.src = view.dataset.src + (how === 'open' ? '' : '?site=1'); frame.title = 'Witches and Wizards'; frame.allow = 'fullscreen; autoplay; clipboard-write';
  view.replaceChildren(frame); frame.focus();
  tick ||= setInterval(() => document.hidden || me(), 60000);
}
el('start').addEventListener('click', () => start('open'));
el('asme').addEventListener('click', () => MX.user ? start('login') : picks());
el('asguest').addEventListener('click', () => start('guest'));
// logged in: play as yourself or as a guest. Logged out: one Play button
function picks() {
  const u = MX.user; PLAY.hidden = !!u; PICK.hidden = !u; if (u) NAME_.textContent = `Play as "${u.name}"`;
}
// The game asks for the login, and only ever gets the short-lived access token. This page keeps the part that renews it
const send = m => frame?.contentWindow.postMessage(m, FROM);
addEventListener('message', async e => {
  if (!frame || e.source !== frame.contentWindow || e.origin !== FROM) return;
  const t = e.data?.t;
  // a guest wants an account, for example for multiplayer: start again as themselves when logged in here
  if (t === 'mystix-signup' || t === 'mystix-signin') {
    if (MX.user && mode !== 'login') { frame = null; view.replaceChildren(...HOME); return start('login'); }
    if (!MX.user) location.href = 'account.html?to=game#' + (t === 'mystix-signup' ? 'register' : 'login');
    return;
  }
  if (t !== 'mystix-ready' && t !== 'mystix-token') return;
  if (mode === 'guest') return send({ t: 'mystix-guest' });
  if (mode !== 'login') return;
  const f = frame, k = await MX.token(); if (f !== frame) return;
  if (k && MX.user?.name === as) send({ t: 'mystix-login', name: as, token: k, exp: MX.user.exp });
  else if (MX.user?.name !== as) send({ t: 'mystix-out' });   // no answer while offline: the game asks again
});
// logged out, or someone else logged in: the game saves once more, then closes
addEventListener('mx-account', () => {
  if (frame && mode === 'login' && MX.user?.name !== as) { const f = frame; send({ t: 'mystix-out' }); setTimeout(() => { if (frame === f) { frame = null; mode = ''; view.replaceChildren(...HOME); picks(); } }, 2000); }
  else picks();
});
picks();

// Full screen. iPhones don't allow real full screen, so there the game fills the page instead.
const wrap = el('wrap'), fill = on => { wrap.classList.toggle('fill', on); document.documentElement.classList.toggle('locked', on); };
el('full').addEventListener('click', async () => {
  if (!MX.user) start('open');
  try { await wrap.requestFullscreen(); } catch { fill(true); }
});
el('exit').addEventListener('click', () => fill(false));

// Reviews. Play time is "Time in the Game" from the player's own account, and the server checks the 2 hours again.
const form = el('review'), STAR = document.querySelector('.stars svg');
let mine = null, touched = false, editing = false, all = [];
const words = s => `${Math.floor(s / 3600)}h ${Math.floor(s / 60) % 60}m`;
const say = t => { el('said').textContent = t; el('said').hidden = !t; };

function card(r) {
  const a = document.createElement('article'), by = document.createElement('div'), n = MX.who(r.name), s = document.createElement('span'), d = document.createElement('small'), p = document.createElement('p');
  by.className = 'by'; s.className = 'stars'; p.textContent = r.body; d.textContent = new Date(r.at).toLocaleDateString();
  s.setAttribute('role', 'img'); s.setAttribute('aria-label', r.stars + ' out of 5 stars');
  for (let i = 1; i <= 5; i++) { const x = STAR.cloneNode(true); if (i > r.stars) x.style.color = '#d5cbb0'; s.append(x); }
  by.append(n, s, d); a.append(by, p);
  // your own review: the only way to change it
  if (MX.user && r.name === MX.user.name) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'edit'; b.textContent = 'Edit'; b.setAttribute('aria-label', 'Edit your review');
    b.onclick = () => { editing = true; say(''); form.elements.stars.value = r.stars; el('r').value = r.body; show(); form.scrollIntoView({ block: 'center' }); el('r').focus({ preventScroll: true }); };
    a.className = 'own'; by.append(b);
  }
  return a;
}
async function reviews() {
  const r = await MX.rpc('mx_reviews', { p_game: GAME });
  if (r.ok && r.d?.list.length) { all = r.d.list; list(); }
}
// the newest 100, and always your own
function list() {
  if (!all.length) return; const u = MX.user, own = u && mine?.stars && !all.some(r => r.name === u.name);
  el('list').replaceChildren(...(own ? [{ name: u.name, stars: mine.stars, body: mine.body, at: mine.at || Date.now() }, ...all] : all).map(card));
}
function show() {
  form.hidden = !!mine?.stars && !editing; el('stop').hidden = !editing; el('rt').textContent = editing ? 'Edit your review' : 'Write a review';
  const t = el('time'), ok = !!mine && mine.played >= mine.need;
  el('fields').disabled = el('post').disabled = !ok;
  el('bar').style.width = !mine ? 0 : ok ? '100%' : mine.played / mine.need * 100 + '%';
  dispatchEvent(new Event('mx-me'));
  el('post').textContent = editing ? 'Save changes' : 'Post review';
  if (mine) t.textContent = mine.team ? "You're on the Mystix team, so you can write a review any time." : ok ? `You've played for ${words(mine.played)}, so you can write a review.` : `Play for 2 hours to write a review. Your account has ${words(mine.played)} so far. It updates when the game saves online.`;
  else {
    const a = (x, h) => { const l = document.createElement('a'); l.textContent = x; l.href = 'account.html?to=game#' + h; return l; };
    t.replaceChildren(a('Log in', 'login'), ' or ', a('register', 'register'), ' to write a review. You also need 2 hours in the game, played while logged in to the same account.');
  }
}
async function me() {
  const k = await MX.token();
  if (!k) { if (!MX.user) { mine = null; show(); } return; }
  const r = await MX.rpc('mx_me', { p_game: GAME }, k);
  if (!r.ok || !r.d) { if (!mine) el('time').textContent = MX.why(r); return; }
  const first = !mine; mine = r.d; show(); if (first) list();
}
el('stop').addEventListener('click', () => { editing = false; form.reset(); say(''); show(); });
form.addEventListener('input', () => { touched = true; });
form.addEventListener('submit', async e => {
  e.preventDefault(); el('post').disabled = true; say('Posting...');
  const k = await MX.token(), r = k ? await MX.rpc('mx_review', { p_game: GAME, p_stars: +form.elements.stars.value, p_body: el('r').value }, k) : { code: 'offline' };
  say(!r.ok ? MX.why(r) : { ok: 'Your review is posted. Thank you!', early: 'You need 2 hours in the game first.', bad: 'Pick your stars and write a few words.' }[r.d]);
  if (r.ok && r.d === 'ok') { touched = editing = false; form.reset(); await Promise.all([me(), reviews()]); }
  show();
});
addEventListener('mx-account', () => { form.reset(); touched = editing = false; mine = null; say(''); show(); list(); me(); });
addEventListener('visibilitychange', () => { if (!document.hidden) me(); });
show(); me(); reviews();
