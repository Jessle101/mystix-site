// The Download page. The server checks all three goals and sends the links only when they are reached.
const GAME = 'witches-and-wizards', el = id => document.getElementById(id);
const SYSTEMS = { windows: 'Windows', mac: 'Mac', linux: 'Linux', android: 'Android', ios: 'iPhone and iPad' };
const words = s => `${Math.floor(s / 3600)}h ${Math.floor(s / 60) % 60}m`;
const bar = (id, n, need) => { el(id).style.width = Math.min(100, n / need * 100) + '%'; };

function show(d) {
  bar('b1', d?.played || 0, 86400); bar('b2', d?.found || 0, 200);
  el('t1').textContent = `${words(d?.played || 0)} of 24h`; el('t2').textContent = `${d?.found || 0} of 200`;
  bar('b3', d?.stars >= (d?.need_stars || 4) ? 1 : 0, 1); el('t3').textContent = d?.stars ? `You gave ${d.stars} star${d.stars > 1 ? 's' : ''}` : 'No review yet';
  el('files').replaceChildren(...Object.entries(SYSTEMS).map(([k, name]) => {
    const url = d?.open && /^https:\/\//.test(d.files[k] || '') ? d.files[k] : '';
    const x = document.createElement(url ? 'a' : 'button'), note = document.createElement('small');
    x.className = 'go'; x.textContent = name; note.textContent = url ? 'Download' : d?.open ? 'Coming soon' : 'Locked'; x.append(note);
    if (url) { x.href = url; x.rel = 'noopener'; } else x.disabled = true;
    return x;
  }));
  const s = el('state');
  if (d) s.textContent = d.team ? `You're on the Mystix team, ${d.name}, so the downloads are open.` : d.open ? `You've unlocked the downloads, ${d.name}. Thank you for playing!` : 'Reach all three goals to unlock the downloads. Your progress updates when the game saves online.';
  else {
    const a = (x, h) => { const l = document.createElement('a'); l.textContent = x; l.href = 'account.html?to=download#' + h; return l; };
    s.replaceChildren(a('Log in', 'login'), ' or ', a('register', 'register'), ' to see your progress. It counts while you play logged in to the same account.');
  }
}
async function load() {
  const k = await MX.token();
  if (!k) { if (!MX.user) show(null); return; }
  const r = await MX.rpc('mx_downloads', { p_game: GAME }, k);
  if (r.ok && r.d) show(r.d); else el('state').textContent = MX.why(r);
}
addEventListener('mx-account', () => { show(null); load(); });
addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
show(null); load();
