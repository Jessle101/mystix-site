// The VIP page. The server checks the goals and gives the flair.
const el = id => document.getElementById(id), NEED = 72000;
const words = s => `${Math.floor(s / 3600)}h ${Math.floor(s / 60) % 60}m`;
const row = (n, part, text) => { el('b' + n).style.width = Math.min(100, part * 100) + '%'; el('t' + n).textContent = text; };

function show(d) {
  const p = d?.played || 0, a = d?.ach || 0;
  row(1, p / NEED, `${words(p)} of 20h`); row(2, a / 25, `${a} of 25`);
  row(3, d?.win ? 1 : 0, d?.win ? 'Done' : 'Not yet'); row(4, d?.review ? 1 : 0, d?.review ? 'Done' : 'Not yet');
  const s = el('state'), link = (x, h) => { const l = document.createElement('a'); l.textContent = x; l.href = h; return l; };
  if (!d) return s.replaceChildren(link('Log in', 'account.html?to=vip#login'), ' or ', link('register', 'account.html?to=vip#register'), ' to see your progress. It counts while you play logged in to the same account.');
  if (d.team) return s.replaceChildren(`You're on the Mystix team, ${d.name}, so you always have VIP. `, link('Choose your flair', 'account.html#profile'));
  if (d.until) return s.replaceChildren(`You're VIP until ${new Date(d.until).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' })}, ${d.name}. `, link('Choose your flair', 'account.html#profile'));
  s.textContent = 'Your progress updates when the game saves online.';
}
async function load() {
  const k = await MX.token();
  if (!k) { if (!MX.user) show(null); return; }
  const r = await MX.rpc('mx_vip', {}, k);
  if (r.ok && r.d) show(r.d); else el('state').textContent = MX.why(r);
}
addEventListener('mx-account', () => { show(null); load(); });
addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
show(null); load();
