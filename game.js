// The game loads when the player presses Play.
const GAME = 'witches-and-wizards', el = id => document.getElementById(id);
let started = false;

function start() {
  if (started) return;
  started = true;
  const box = el('game'), frame = document.createElement('iframe');
  frame.src = box.dataset.src; frame.title = 'Witches and Wizards'; frame.allow = 'fullscreen; autoplay; clipboard-write';
  box.replaceChildren(frame); frame.focus();
  setInterval(() => document.hidden || me(), 60000);
}
el('start').addEventListener('click', start);

// Full screen. iPhones don't allow real full screen, so there the game fills the page instead.
const wrap = el('wrap'), fill = on => { wrap.classList.toggle('fill', on); document.documentElement.classList.toggle('locked', on); };
el('full').addEventListener('click', async () => {
  start();
  try { await wrap.requestFullscreen(); } catch { fill(true); }
});
el('exit').addEventListener('click', () => fill(false));

// Reviews. Play time is "Time in the Game" from the player's own account, and the server checks the 2 hours again.
const form = el('review'), STAR = document.querySelector('.stars svg');
let mine = null, touched = false;
const words = s => `${Math.floor(s / 3600)}h ${Math.floor(s / 60) % 60}m`;
const say = t => { el('said').textContent = t; el('said').hidden = !t; };

function card(r) {
  const a = document.createElement('article'), by = document.createElement('div'), n = document.createElement('b'), s = document.createElement('span'), d = document.createElement('small'), p = document.createElement('p');
  by.className = 'by'; s.className = 'stars'; n.textContent = r.name; p.textContent = r.body; d.textContent = new Date(r.at).toLocaleDateString();
  s.setAttribute('role', 'img'); s.setAttribute('aria-label', r.stars + ' out of 5 stars');
  for (let i = 1; i <= 5; i++) { const x = STAR.cloneNode(true); if (i > r.stars) x.style.color = '#d5cbb0'; s.append(x); }
  by.append(n, s, d); a.append(by, p); return a;
}
async function reviews() {
  const r = await MX.rpc('mx_reviews', { p_game: GAME });
  if (r.ok && r.d?.list.length) el('list').replaceChildren(...r.d.list.map(card));
}
function show() {
  const t = el('time'), ok = !!mine && mine.played >= mine.need;
  el('fields').disabled = el('post').disabled = !ok;
  el('bar').style.width = !mine ? 0 : ok ? '100%' : mine.played / mine.need * 100 + '%';
  dispatchEvent(new Event('mx-me'));
  el('post').textContent = mine?.stars ? 'Update review' : 'Post review';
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
  mine = r.d; show();
  if (mine.stars && !touched) { form.elements.stars.value = mine.stars; el('r').value = mine.body; }
}
form.addEventListener('input', () => { touched = true; });
form.addEventListener('submit', async e => {
  e.preventDefault(); el('post').disabled = true; say('Posting...');
  const k = await MX.token(), r = k ? await MX.rpc('mx_review', { p_game: GAME, p_stars: +form.elements.stars.value, p_body: el('r').value }, k) : { code: 'offline' };
  say(!r.ok ? MX.why(r) : { ok: 'Your review is posted. Thank you!', early: 'You need 2 hours in the game first.', bad: 'Pick your stars and write a few words.' }[r.d]);
  if (r.ok && r.d === 'ok') { touched = false; await Promise.all([me(), reviews()]); }
  show();
});
addEventListener('mx-account', () => { form.reset(); touched = false; mine = null; say(''); show(); me(); });
addEventListener('visibilitychange', () => { if (!document.hidden) me(); });
show(); me(); reviews();
