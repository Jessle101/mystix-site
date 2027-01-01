// Friends and direct messages. The rules are on the server (social.sql), the same ones as in the game.
{
  const $ = id => document.getElementById(id), call = async (f, b = {}) => { const k = await MX.token(); return k ? MX.rpc(f, b, k) : { code: 'offline' }; };
  const tell = t => { $('told').textContent = t || ''; $('told').hidden = !t; };
  const rank = p => ({ on: 2, idle: 1 })[p.st] || 0, STATE = { on: 'Online', idle: 'Idle' };
  const SORT = { medals: ['Medals', (a, b) => b.medals - a.medals || b.ach - a.ach], ach: ['Achievements', (a, b) => b.ach - a.ach || b.medals - a.medals], name: ['Name', () => 0], on: ['Online first', (a, b) => rank(b) - rank(a) || b.fav - a.fav || b.medals - a.medals], new: ['Newest', (a, b) => new Date(b.at) - new Date(a.at)] };
  const SAY = { wait: 'You did that a lot just now. Wait a few minutes, then try again.', nobody: 'There is no player with that name.', self: 'That is you!', already: 'You are already friends.', full: 'A friends list holds up to 200 friends.', many: 'You have too many open requests. Cancel one first.', blocked: 'You blocked this player. Unblock everyone first.', age: 'Add your date of birth first.' };
  let F = null, P = null, seen = '', who = '', end = 0, top = 0, turn = 0, busy = false;
  const btn = (text, go, cls = '', label) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = text; if (label) b.setAttribute('aria-label', label); b.onclick = async () => { b.disabled = true; await go(); if (b.isConnected) b.disabled = false; }; return b; };
  function row(p, small, ...acts) {
    const d = document.createElement('div'), n = document.createElement('div'), a = document.createElement('div'); d.className = 'pal'; n.className = 'nm'; a.className = 'acts'; d.dataset.n = p.name;
    if (p.ink) MX.setInk(p.name, p.ink); n.append(MX.face(p.pic || '', p.name), MX.who(p.name), ...MX.tags(p.flair)); if (small) { const s = document.createElement('small'); s.append(...[small].flat()); n.append(s); } a.append(...acts); d.append(n, a); return d;
  }
  async function act(name, what, good) {
    const r = await call('mx_friend', { p_name: name, p_what: what }), ok = r.ok && ['ok', 'friends'].includes(r.d);
    tell(!r.ok ? MX.why(r) : !ok ? SAY[r.d] || 'That is not there any more.' : r.d === 'friends' ? `You and ${name} are friends now.` : good); await pull(); return ok;
  }
  async function pull() {
    if (!MX.user) return; const u = MX.user.name, [f, p] = await Promise.all([call('mx_friends'), call('mx_ping', { p_here: false })]); if (MX.user?.name !== u) return;
    if (!f.ok || !f.d) { if (!F) $('list').textContent = MX.why(f); return; }
    if (!f.d.age) { const a = document.createElement('a'); a.href = 'account.html?to=friends#born'; a.textContent = 'Add your date of birth'; $('out').replaceChildren(a, ' to your account to use your friends list.'); $('out').hidden = false; $('pals').hidden = true; return; }
    F = f.d; P = p.ok ? p.d : null; const k = JSON.stringify([F, P?.battles, $('sort').value]); if (k !== seen) { seen = k; draw(); }
    if (who && !F.list.some(x => x.name === who && x.dm)) shut('Messages with this player are not available right now.');
  }
  function draw() {
    const S = SORT[$('sort').value], L = [...F.list].sort((a, b) => (S !== SORT.on && b.fav - a.fav) || S[1](a, b) || a.name.localeCompare(b.name)); $('cnt').textContent = L.length ? `Friends (${L.length})` : 'Friends';
    L.forEach(p => MX.setState(p.name, p.st || ''));
    $('list').replaceChildren(...L.map(p => {
      const fav = btn('★', () => act(p.name, p.fav ? 'unfav' : 'fav'), 'star', `Favorite: ${p.name}`), msg = btn(p.unread ? `Message (${p.unread})` : 'Message', () => talk(p), p.unread ? 'go new' : 'go'); fav.setAttribute('aria-pressed', !!p.fav);
      const r = row(p, [`${STATE[p.st] || 'Invisible'} · ${p.medals} Medals · ${p.ach} Achievements`], ...(p.dm ? [msg] : []),
        btn('Remove', async () => await MX.sure('Remove friend?', `Are you sure you want to remove ${p.name} from your friends?`, 'Remove') && act(p.name, 'remove', `${p.name} was removed.`), 'link'),
        btn('Block', async () => await MX.sure('Block player?', `Are you sure you want to block ${p.name}? They leave your friends list, and you won't see their messages.`, 'Block') && act(p.name, 'block', `${p.name} is blocked.`), 'link')); r.prepend(fav); return r;
    }), ...(L.length ? [] : [Object.assign(document.createElement('p'), { textContent: 'No friends yet. Search for a player to add your first one.' })]));
    const q = [...F.asks.map(p => row(p, 'wants to be your friend', btn('Accept', () => act(p.name, 'accept'), 'go'), btn('Decline', () => act(p.name, 'decline'), 'link'))), ...F.sent.map(p => row(p, 'has not answered yet', btn('Cancel', () => act(p.name, 'cancel'), 'link')))];
    $('req').hidden = !q.length; $('req').lastElementChild.replaceChildren(...q);
    // the lobby itself is in the game, so here an invite shows its code
    const v = P?.battles || []; $('inv').hidden = !v.length; $('inv').lastElementChild.replaceChildren(...v.map(p => { const a = document.createElement('a'); a.className = 'go'; a.href = 'witches-and-wizards.html'; a.textContent = 'Play'; return row(p, `Join with the lobby code ${p.code} in Casual`, a, btn('Decline', async () => { await call('mx_battle_done', { p_name: p.name }); await pull(); }, 'link')); }));
    $('unb').hidden = !F.blocked; $('unb').textContent = `Unblock everyone (${F.blocked})`;
  }
  // ---------- one talk ----------
  const line = m => {
    const p = document.createElement('p'), t = document.createElement('small'), n = document.createElement('b'); t.textContent = MX.when(m.at); if (m.mine) { p.className = 'me'; n.textContent = 'You'; } p.append(m.mine ? n : MX.who(who), ' ', t);
    if (!m.mine) { const b = btn('Report', async () => { if (!await MX.sure('Report message?', `Are you sure you want to report this message from ${who} to the Mystix team?`, 'Report')) return; const r = await call('mx_dm_report', { p_id: m.id }); if (r.ok && r.d === 'ok') { b.replaceWith(' Reported'); } else tell(r.ok ? SAY[r.d] || 'That is not there any more.' : MX.why(r)); }); p.append(b); }
    p.append(document.createElement('br'), m.body); return p;
  };
  function shut(t) { who = ''; turn++; $('dm').hidden = true; tell(t); }
  function talk(p) { who = p.name; turn++; end = top = 0; $('dmn').replaceChildren(MX.who(who)); $('log').replaceChildren(); $('empty').textContent = 'Loading...'; $('empty').hidden = false; $('dm').hidden = false; $('dm').scrollIntoView({ block: 'nearest' }); $('line').focus(); return hear(); }
  async function hear() {
    if (!who || busy) return; busy = true; const t = turn, r = await call('mx_dms', { p_name: who, p_after: end }); busy = false; if (t !== turn) return hear(); const log = $('log');
    if (!r.ok || !r.d) { if (!end) $('empty').textContent = MX.why(r); return; } if (r.d.state !== 'ok') return shut('Messages with this player are not available right now.');
    const L = r.d.list; if (L.length) { const low = log.scrollHeight - log.scrollTop - log.clientHeight < 60; if (!end) { top = L[0].id; if (L.length > 49) older(); } log.append(...L.map(line)); if (low || !end) log.scrollTop = log.scrollHeight; end = L.at(-1).id; }
    $('empty').textContent = 'No messages yet.'; $('empty').hidden = !!end;
  }
  function older() { const log = $('log'), b = btn('Show older messages', async () => { const r = await call('mx_dms', { p_name: who, p_before: top }), L = r.d?.list || [], h = log.scrollHeight; b.remove(); if (!L.length) return; top = L[0].id; log.prepend(...L.map(line)); if (L.length > 49) older(); log.scrollTop += log.scrollHeight - h; }); log.prepend(b); }
  $('say').addEventListener('submit', async e => {
    e.preventDefault(); const text = $('line').value.trim(), b = $('send'); if (!text || b.disabled) return; b.disabled = true; tell(''); const r = await call('mx_dm', { p_name: who, p_body: text }); b.disabled = false;
    if (r.ok && r.d === 'ok') { $('line').value = ''; $('log').scrollTop = $('log').scrollHeight; await hear(); $('log').scrollTop = $('log').scrollHeight; } else if (r.d === 'no') shut('Messages with this player are not available right now.');
    else tell(!r.ok ? MX.why(r) : { slow: 'Wait a second between messages.', rude: 'That message has a blocked word in it. Please change it.', bad: 'Messages can be up to 300 characters.' }[r.d] || MX.why({})); $('line').focus();
  });
  $('dmx').onclick = () => shut('');
  // ---------- find a player ----------
  let late = 0, last = '';
  const look = async () => {
    const t = $('add').value.trim(); last = t; if (t.length < 2) return $('found').replaceChildren(); const r = await MX.rpc('mx_find', { p_text: t }); if (last !== t) return; const is = (l, n) => F?.[l].some(x => x.name === n), L = (r.ok ? r.d : []).filter(p => p.name !== MX.user?.name);
    $('found').replaceChildren(...(L.length ? L.map(p => row(p, is('list', p.name) ? 'is your friend' : is('sent', p.name) ? 'has not answered yet' : '', ...(is('list', p.name) || is('sent', p.name) ? [] : [btn(is('asks', p.name) ? 'Accept' : 'Add', async () => { await act(p.name, 'ask', `Your request was sent to ${p.name}.`); look(); }, 'go')]))) : [r.ok ? 'No player found.' : MX.why(r)]));
  };
  $('add').addEventListener('input', () => { clearTimeout(late); late = setTimeout(look, 300); }); $('look').addEventListener('submit', e => { e.preventDefault(); clearTimeout(late); look(); });
  $('unb').onclick = async () => await MX.sure('Unblock everyone?', 'Everyone you blocked can message you and ask to be friends again.', 'Unblock') && act('', 'unblock', 'Nobody is blocked any more.');
  $('sort').replaceChildren(...Object.entries(SORT).map(([k, [n]]) => new Option(n, k))); try { $('sort').value = localStorage.getItem('mystix-sort') || 'on'; } catch {} if (!$('sort').value) $('sort').value = 'on';
  $('sort').onchange = () => { try { localStorage.setItem('mystix-sort', $('sort').value); } catch {} if (F) draw(); };
  function start() {
    F = P = null; seen = ''; shut(''); $('pals').hidden = !MX.user; $('out').hidden = !!MX.user;
    if (!MX.user) { const a = document.createElement('a'); a.href = 'account.html#login'; a.textContent = 'Log in'; $('out').replaceChildren(a, ' to see your friends. You need an account for friends and messages.'); } else pull();
  }
  addEventListener('mx-account', start); start(); setInterval(() => document.hidden || hear(), 4000); setInterval(() => document.hidden || pull(), 10000);
}
