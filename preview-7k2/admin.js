// The admin page of the Mystix team. The server gives the data to accounts of the Mystix team and to nobody else (mx_admin in social.sql).
{
  const $ = id => document.getElementById(id), day = t => t ? new Date(t).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) : '', time = t => t ? new Date(t).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'Never';
  // the site search can open this page with a name or an email already typed in
  const typed = () => { const t = new URLSearchParams(location.hash.slice(1)).get('find'); if (t) $('q').value = t.slice(0, 60); return !!t; }; typed(); addEventListener('hashchange', () => { if (typed()) open('players'); });
  let n = 0, turn = 0, late = 0; const tell = t => { $('told').textContent = t; $('told').hidden = !t; };
  async function load(more) {
    const t = ++turn; if (!more) n = 0; if (!MX.user) { $('all').hidden = true; return tell('Log in with a Mystix team account to see this page.'); }
    const k = await MX.token(), r = k ? await MX.rpc('mx_admin', { p_text: $('q').value, p_skip: n }, k) : { code: 'offline' }; if (t !== turn) return;
    if (!r.ok || !r.d) { $('all').hidden = true; return tell(r.status === 400 ? 'This page is only for the Mystix team.' : MX.why(r)); }
    tell(''); $('all').hidden = false; $('tot').replaceChildren(...r.d.totals.map(([a, b]) => { const d = document.createElement('div'), x = document.createElement('dt'), y = document.createElement('dd'); x.textContent = a; y.textContent = Number(b).toLocaleString(); d.append(y, x); return d; }));
    const rows = r.d.list.map(p => {
      const tr = document.createElement('tr'), name = document.createElement('td'), s = document.createElement('small'); name.append(MX.who(p.name)); if (p.role) { s.textContent = p.role === 'team' ? ' Team' : ' Moderator'; name.append(s); }
      const chat = [p.ban === 'always' ? 'Banned permanently' : p.ban ? `Banned until ${time(p.ban)}` : '', p.mute ? `Muted until ${time(p.mute)}` : ''].filter(Boolean).join(', ') || 'OK';
      tr.append(name, ...[p.email, day(p.joined), time(p.seen), `${Math.floor(p.played / 3600)}h ${Math.floor(p.played / 60) % 60}m`, chat].map(v => { const c = document.createElement('td'); c.textContent = v; return c; })); if (chat !== 'OK') tr.className = 'bad'; return tr;
    });
    if (more) $('rows').append(...rows); else $('rows').replaceChildren(...rows); n += rows.length; $('cnt').textContent = `Players (${r.d.found})`; $('more').hidden = n >= r.d.found;
  }
  const call = async (f, b = {}) => { const k = await MX.token(); return k ? MX.rpc(f, b, k) : { code: 'offline' }; }, para = (t, c = '') => { const p = document.createElement('p'); p.textContent = t; p.className = c; return p; };
  let tab = 'players', logAt = null, chatAt = 0;
  // reports from Global Chat, direct messages and the contact form
  const KIND = { chat: 'Global Chat', dm: 'Direct message', contact: 'Contact form' };
  async function reports() {
    const r = await call('mx_admin_reports', { p_done: $('old').checked }); if (!r.ok) return tell(MX.why(r));
    $('reps').replaceChildren(...(r.d.length ? r.d.map(x => {
      const d = document.createElement('article'), h = document.createElement('p'), b = document.createElement('button'); d.className = 'rep'; b.type = 'button'; b.className = 'go'; b.textContent = x.done ? 'Not handled yet' : 'Mark as handled';
      h.append(Object.assign(document.createElement('b'), { textContent: KIND[x.kind] + (x.topic ? `: ${x.topic}` : '') }), ` · ${time(x.at)}`); d.append(h, para(`From ${x.by_name || 'someone who left'}${x.email ? ` (${x.email})` : ''}${x.about ? `, about ${x.about}` : ''}`), para(x.body, 'said'), b);
      b.onclick = async () => { b.disabled = true; const q = await call('mx_admin_done', { p_kind: x.kind, p_no: x.no, p_done: !x.done }); if (q.ok && q.d === 'ok') { d.remove(); load(); if (!$('reps').children.length) reports(); } else { b.disabled = false; tell(MX.why(q)); } }; return d;
    }) : [para($('old').checked ? 'No handled reports yet.' : 'Nothing to handle right now.')]));
  }
  // the log. It can't be changed
  const WHAT = { ban: x => `${x.name} was banned ${x.note === '-1' ? 'permanently' : 'for ' + MX.long(+x.note)}`, unban: x => `${x.name} was unbanned`, mute: x => `${x.name} was muted for ${MX.long(+x.note)}`, unmute: x => `${x.name} was unmuted`, mod: x => `${x.name} became a moderator`, unmod: x => `${x.name} is no longer a moderator`,
    report: x => `${x.by_name || 'Someone'} reported ${x.name} (${x.note})`, contact: x => `${x.name} wrote with the contact form (${x.note})`, new: x => `${x.name} created an account` };
  async function log(more) {
    if (!more) logAt = null; const r = await call('mx_admin_log', { p_before: logAt }); if (!r.ok) return tell(MX.why(r));
    const L = r.d.map(x => { const li = document.createElement('li'), t = document.createElement('small'); t.textContent = time(x.at); li.className = 'w-' + x.what; li.append(t, ' ', (WHAT[x.what] || (y => y.name))(x), x.by_name && x.what !== 'report' ? ` by ${x.by_name}` : ''); return li; });
    if (more) $('alog').append(...L); else $('alog').replaceChildren(...(L.length ? L : [para('Nothing yet.')])); if (r.d.length) logAt = r.d.at(-1).id; $('lmore').hidden = r.d.length < 50;
  }
  async function hear() {
    if (tab !== 'team' || document.hidden) return; const r = await call('mx_admin_chat', { p_after: chatAt }), box = $('log'); if (!r.ok || tab !== 'team') return; const L = r.d.filter(m => m.id > chatAt); if (!L.length) return; const low = !chatAt || box.scrollHeight - box.scrollTop - box.clientHeight < 60;
    box.append(...L.map(m => { const p = document.createElement('p'), t = document.createElement('small'); t.textContent = MX.when(m.at); if (m.mine) p.className = 'me'; p.append(MX.who(m.name), ' ', t, document.createElement('br'), m.body); return p; })); chatAt = L.at(-1).id; if (low) box.scrollTop = box.scrollHeight;
  }
  $('tsay').addEventListener('submit', async e => { e.preventDefault(); const t = $('line').value.trim(); if (!t || $('send').disabled) return; $('send').disabled = true; const r = await call('mx_admin_say', { p_body: t }); $('send').disabled = false; if (r.ok && r.d === 'ok') { $('line').value = ''; $('log').scrollTop = $('log').scrollHeight; await hear(); $('log').scrollTop = $('log').scrollHeight; } else tell(MX.why(r)); $('line').focus(); });
  const open = t => { tab = t; tell(''); document.querySelectorAll('[data-t]').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === t)); document.querySelectorAll('[data-s]').forEach(s => s.hidden = s.dataset.s !== t); ({ reports, log: () => log(), team: hear, players: () => load() })[t](); };
  document.querySelectorAll('[data-t]').forEach(b => b.onclick = () => open(b.dataset.t)); $('old').onchange = reports; $('lmore').onclick = () => log(true); setInterval(hear, 4000);
  $('q').addEventListener('input', () => { clearTimeout(late); late = setTimeout(load, 300); }); $('more').onclick = () => load(true); addEventListener('mx-account', () => { $('rows').replaceChildren(); $('reps').replaceChildren(); $('alog').replaceChildren(); $('log').replaceChildren(); chatAt = 0; open('players'); }); load();
}
