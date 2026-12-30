// The search in the top bar of every page: a small lens that opens a box, like the Library's search in the game.
// Pages are listed here. Players, reviews and chat come from mx_search (search.sql), which decides what the person asking may see.
(() => {
  const acct = document.getElementById('acct'); if (!acct) return;
  const GAME = 'witches-and-wizards.html', el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; };
  // name, what it is, address, more words that find it. who: in = only when logged in, out = only when logged out, team = only when the server says so
  const PAGES = [
    ['Home', 'Trailer and featured game', 'index.html', 'start main mystix'],
    ['Play', 'See all the games', 'play.html', 'games choose card'],
    ['Witches and Wizards', 'Play the game', GAME, 'start deck bosses pvp multiplayer roguelike guest full screen'],
    ['Reviews', 'Read and write reviews', GAME + '#reviews', 'rating stars feedback witches wizards'],
    ['Global Chat', 'Talk with other players', GAME + '#talk', 'live chat message talk witches wizards'],
    ['Leaderboard', 'Players ranked by achievements', 'leaderboard.html', 'top best rank ranking achievements first'],
    ['VIP', 'Earn the VIP flair', 'vip.html', 'goals flair premium underdog download app'],
    ['Friends', 'Your friends and messages', 'friends.html', 'add friend requests direct messages dm battle invites'],
    ['Contact', 'Report bugs, leave an idea', 'contact.html', 'help support email bug suggest idea question'],
    ['Your profile', 'Picture, flairs, stats and account', 'account.html#profile', 'settings account name colour color password email description enchantments', 'in'],
    ['Log In', 'Use your game account', 'account.html#login', 'sign in login account forgot password reset', 'out'],
    ['Register', 'Make an account', 'account.html#register', 'sign up signup create new account', 'out'],
    ['Admin', 'Players, reports, log and admin chat', 'admin.html', 'team moderate ban mute users emails', 'team']];
  const f = el('form'), i = el('input'), b = el('button'), out = el('div'); let late = 0, last = '', turn = 0, team = false;
  f.id = 'find'; f.setAttribute('role', 'search'); i.type = 'search'; i.placeholder = 'Search Mystix'; i.maxLength = 40; i.autocomplete = 'off'; i.spellcheck = false; i.enterKeyHint = 'search'; i.setAttribute('autocapitalize', 'off'); i.setAttribute('aria-label', 'Search Mystix'); i.inert = true;
  b.type = 'button'; b.setAttribute('aria-label', 'Search'); b.title = 'Search'; b.setAttribute('aria-expanded', 'false');
  b.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="10" cy="10" r="6.5" fill="none" stroke="currentColor" stroke-width="3"/><path d="M15 15l6 6" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/></svg>';
  out.hidden = true; f.append(i, b, out); acct.before(f);

  const row = (href, icon, title, text) => { const a = el('a'), d = el('span', 'tx'), n = el('b', '', title); a.href = href; if (icon) a.append(icon); d.append(n); if (text) d.append(el('small', '', text)); a.append(d); a.name_ = n; return a; };
  const group = (name, L) => L.length ? [el('p', 'gr', name), ...L] : [];
  const profile = n => 'account.html?player=' + encodeURIComponent(n);
  const mine = p => !p[4] || (p[4] === 'team' ? team : p[4] === (MX.user ? 'in' : 'out'));
  const pages = t => {
    const w = t.toLowerCase().split(/\s+/), hit = p => { const x = (p[0] + ' ' + p[1] + ' ' + p[3]).toLowerCase(); return w.every(k => x.includes(k)); }, first = p => p[0].toLowerCase().startsWith(w[0]) ? 0 : 1;
    return PAGES.filter(p => mine(p) && hit(p)).sort((a, z) => first(a) - first(z)).slice(0, 5).map(p => row(p[2], null, p[0], p[1]));
  };
  // the achievements' names, loaded when the box first opens
  let ach = null; const more = () => ach ||= typeof ACH === 'object' ? Promise.resolve() : new Promise(done => { const s = el('script'); s.src = 'ach.js?v=1.363'; s.onload = s.onerror = done; document.body.append(s); });
  const medals = t => typeof ACH !== 'object' ? [] : Object.values(ACH).filter(a => (a[0] + ' ' + a[1]).toLowerCase().includes(t.toLowerCase())).slice(0, 4).map(a => { const m = new Image; m.src = `/ach/${a[2]}.png`; m.alt = ''; m.className = 'md'; return row('leaderboard.html', m, a[0], a[1]); });

  const put = L => { out.replaceChildren(...L); out.hidden = !L.length; };
  // before anything is typed: the pages that are not in the top bar
  const start = () => put(group('Go to', PAGES.filter(p => mine(p) && ['VIP', 'Friends', 'Global Chat', 'Your profile', 'Admin'].includes(p[0])).map(p => row(p[2], null, p[0], p[1]))));
  async function look() {
    const t = i.value.trim().replace(/\s+/g, ' '), n = ++turn; last = t; if (t.length < 2) return start();
    const k = MX.user ? await MX.token() : null, [r] = await Promise.all([MX.rpc('mx_search', { p_text: t }, k || undefined), more()]); if (n !== turn || !f.classList.contains('on')) return;
    const d = r.ok && r.d?.state === 'ok' ? r.d : null; if (d) team = d.team === true;
    const L = [...group('Players', (d?.players || []).map(p => { const a = row(profile(p.name), MX.face(p.pic, p.name), p.name); a.player = p.name.toLowerCase(); MX.paint(a.name_, p.name); return a; })), ...group('Pages', pages(t)),
      ...group('Achievements', medals(t)), ...group('Reviews', (d?.reviews || []).map(x => row(profile(x.name), null, `${x.name}, ${x.stars} out of 5 stars`, x.body))),
      ...group('Global Chat', (d?.chat || []).map(x => row(GAME + '#talk', null, `${x.name}, ${MX.when(x.at)}`, x.body))),
      ...(d && team ? group('Admin', [row('admin.html#find=' + encodeURIComponent(t), null, `Look up “${t}”`, 'Names and emails on the admin page')]) : [])];
    if (!d) L.push(el('p', '', r.ok && r.d?.state === 'slow' ? 'Too many searches. Wait a minute, then try again.' : MX.why(r))); else if (!L.length) L.push(el('p', '', 'Nothing found.')); put(L);
  }
  const nav = f.closest('nav'), open = () => { f.classList.add('on'); nav.classList.add('hunting'); b.setAttribute('aria-expanded', 'true'); i.inert = false; i.focus(); more(); if (i.value.trim().length > 1) look(); else start(); };
  const shut = back => { if (!f.classList.contains('on')) return; clearTimeout(late); turn++; f.classList.remove('on'); nav.classList.remove('hunting'); b.setAttribute('aria-expanded', 'false'); i.inert = true; out.hidden = true; if (back) b.focus(); };
  b.onclick = () => { if (!f.classList.contains('on')) open(); else if (i.value.trim()) f.requestSubmit(); else shut(true); };
  i.addEventListener('input', () => { clearTimeout(late); late = setTimeout(look, 300); });
  // Enter opens the player with exactly this name, or the page, or the only result. Otherwise it goes to the first one
  f.addEventListener('submit', async e => {
    e.preventDefault(); clearTimeout(late); await look(); const L = [...out.querySelectorAll('a')], t = last.toLowerCase(); if (t.length < 2 || !L.length) return;
    const go = L.find(a => a.player === t) || L.find(a => a.name_.textContent.toLowerCase() === t) || (L.length === 1 && L[0]); go ? go.click() : L[0].focus();
  });
  f.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); return shut(true); } if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const L = [i, ...out.querySelectorAll('a')], at = L.indexOf(document.activeElement); if (at < 0) return; e.preventDefault(); L[(at + (e.key === 'ArrowDown' ? 1 : L.length - 1)) % L.length].focus();
  });
  addEventListener('click', e => { if (!f.contains(e.target)) shut(); else if (e.target.closest('#find a')) shut(); }); addEventListener('focusin', e => { if (!f.contains(e.target)) shut(); });
  // someone logged in or out: forget what the last one could see
  let name = MX.user?.name; addEventListener('mx-account', () => { if (MX.user?.name === name) return; name = MX.user?.name; team = false; i.value = ''; shut(); out.replaceChildren(); });
})();
