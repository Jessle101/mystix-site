// The admin page: only to look at. The server gives the data to accounts of the Mystix team and to nobody else (mx_admin in social.sql).
{
  const $ = id => document.getElementById(id), day = t => t ? new Date(t).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) : '', time = t => t ? new Date(t).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'Never';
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
  $('q').addEventListener('input', () => { clearTimeout(late); late = setTimeout(load, 300); }); $('more').onclick = () => load(true); addEventListener('mx-account', () => load()); load();
}
