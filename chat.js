// Live chat on the game page. Only logged-in players of 18 or over see the messages. The server checks everything again.
{
  const talk = el('talk'), log = el('log'), form = el('chat'), box = el('line'), join = el('join'), dob = el('dob'), NEED = 900;
  const tell = t => { el('told').textContent = t; el('told').hidden = !t; };
  let last = 0, busy = false, timer = 0, state = '', turn = 0;

  function button(text, m, what, done) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.setAttribute('aria-label', `${text} ${what === 'report' ? 'this message from ' : ''}${m.name}`);
    b.onclick = async () => { b.disabled = true; const r = await flag(m.id, what); if (r) { b.disabled = false; tell(r); } else done(b); };
    return b;
  }
  async function flag(id, what) {
    const k = await MX.token(), r = k ? await MX.rpc('mx_flag', { p_id: id, p_what: what }, k) : { code: 'offline' };
    return !r.ok ? MX.why(r) : r.d === 'ok' ? '' : 'That message is gone.';
  }
  // for @mystix.games accounts: mute or ban the writer of a message, and lift it again
  function bans(m) {
    const s = document.createElement('span'), put = (...x) => s.replaceChildren(...x);
    const act = (text, go) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.setAttribute('aria-label', `${text}: ${m.name}`); b.onclick = go; return b; };
    const set = (text, body, said) => act(text, async () => {
      s.querySelectorAll('button').forEach(b => b.disabled = true);
      const k = await MX.token(), r = k ? await MX.rpc('p_minutes' in body ? 'mx_mute' : 'mx_ban', { p_id: m.id, ...body }, k) : { code: 'offline' };
      if (r.ok && r.d === 'ok') { clear(); tell(`${m.name} ${said}`); return pull(); }
      tell(!r.ok ? MX.why(r) : 'That did not work. The message may be gone.'); start();
    });
    const menu = (title, list) => act(title, () => { put(title + ' for:', ...list, act('Cancel', () => { start(); s.querySelector('button').focus(); })); s.querySelector('button').focus(); });
    const mute = (t, n) => set(t, { p_minutes: n }, `is muted for ${t.toLowerCase()}.`), ban = (t, n) => set(t, { p_hours: n }, n < 0 ? 'is banned from the chat permanently.' : `is banned from the chat for ${t.toLowerCase()}.`), free = 'can write in the chat again.';
    const start = () => m.ban ? put(m.ban === 'always' ? 'Banned permanently' : `Banned until ${when(m.ban)}`, set('Unban', { p_hours: 0 }, free))
      : put(...(m.mute ? [`Muted until ${when(m.mute)}`, set('Unmute', { p_minutes: 0 }, free)] : [menu('Mute', [mute('5 minutes', 5), mute('15 minutes', 15), mute('1 hour', 60)])]), menu('Ban', [ban('1 hour', 1), ban('1 day', 24), ban('7 days', 168), ban('Permanent', -1)]));
    s.className = 'bans'; start(); return s;
  }
  const when = t => new Date(t).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  let admin = false;
  function add(m) {
    const p = document.createElement('p'), n = MX.who(m.name), t = document.createElement('small');
    t.textContent = new Date(m.at).toDateString() === new Date().toDateString() ? new Date(m.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : when(m.at); t.title = new Date(m.at).toLocaleString();
    p.dataset.at = m.at; p.append(n, ...MX.tags(m.flair).flatMap(f => [' ', f]), ' ', t);
    if (m.mine) p.className = 'me';
    else p.append(button('Report', m, 'report', b => { b.textContent = 'Reported'; }), button('Block', m, 'block', () => { clear(); tell(`You won't see messages from ${m.name} any more.`); pull(); }));
    if (admin && !m.mine && m.ban !== 'team') p.append(bans(m));
    p.append(document.createElement('br'), m.body); log.append(p);
  }
  const clear = () => { turn++; last = 0; log.replaceChildren(); };
  async function pull() {
    if (busy || !MX.user) return; busy = true;
    const now = turn, k = await MX.token(), r = k ? await MX.rpc('mx_chat', { p_game: GAME, p_after: last }, k) : { code: 'offline' }; busy = false;
    if (now !== turn) return pull();
    if (!r.ok || !r.d) { if (!last) el('empty').textContent = MX.why(r); return; }
    state = r.d.state; admin = !!r.d.admin; who();
    if (state !== 'ok') return;
    el('unblock').hidden = !r.d.blocked; el('empty').textContent = 'Nothing here yet (for now)';
    if (r.d.list.length) {
      const low = log.scrollHeight - log.scrollTop - log.clientHeight < 60;   // stay put when someone is reading older messages
      r.d.list.forEach(add); last = r.d.list.at(-1).id;
      while (log.children.length > 200) log.firstChild.remove();
      if (low) log.scrollTop = log.scrollHeight;
    }
    while (log.firstChild && Date.now() - new Date(log.firstChild.dataset.at) > 24192e5) log.firstChild.remove();   // 28 days
    el('empty').hidden = !!log.children.length;
  }
  // what to show: a login link when logged out, the date of birth first, then the chat. Nothing under 18
  function who() {
    const ok = state === 'ok', enough = !!mine && (mine.team || mine.played >= NEED);
    talk.hidden = state === 'minor';
    if (!MX.user) {
      const a = document.createElement('a'); a.textContent = 'Login'; a.href = 'account.html?to=game#login';
      el('empty').replaceChildren(a, ' to see chat'); el('empty').hidden = false;
      dob.hidden = log.hidden = form.hidden = join.hidden = el('unblock').hidden = true; return;
    }
    dob.hidden = state !== 'age'; log.hidden = !ok; if (state === 'age') el('empty').hidden = true;
    form.hidden = !ok || !enough; join.hidden = !ok || enough || !mine;
    if (mine) join.textContent = `Play for 15 minutes to join the chat. Your account has ${words(mine.played)} so far. It updates when the game saves online.`;
  }
  // new messages every 4 seconds, only while the page is in view
  const run = () => { clearInterval(timer); if (!document.hidden) { pull(); timer = setInterval(() => (state === '' || state === 'ok') && pull(), 4000); } };
  const SAY = { slow: 'Wait a few seconds between messages.', early: 'You need 15 minutes in the game first.', rude: 'That message has a blocked word in it. Please change it.', banned: "You're permanently banned from the chat.", bad: 'Messages can be up to 300 characters.' };

  // asked once for each account on this device, the first time someone goes to type
  const civil = el('civil'), KEPT = () => 'mystix-civil-' + (MX.user?.id || MX.user?.name || MX.user), agreed = () => { try { return !!localStorage.getItem(KEPT()); } catch { return civil.returnValue === 'yes'; } };
  const ask = () => { if (agreed()) return false; box.blur(); civil.returnValue = ''; if (!civil.open) civil.showModal(); return true; };
  box.addEventListener('focus', ask);
  civil.addEventListener('close', () => { if (civil.returnValue !== 'yes') return; try { localStorage.setItem(KEPT(), '1'); } catch {} box.focus(); });
  form.addEventListener('submit', async e => {
    e.preventDefault(); if (ask()) return; const b = el('send'), text = box.value.trim(); if (!text || b.disabled) return;
    b.disabled = true; tell('');
    const k = await MX.token(), r = k ? await MX.rpc('mx_say', { p_game: GAME, p_body: text }, k) : { code: 'offline' };
    b.disabled = false;
    if (r.ok && r.d === 'ok') { box.value = ''; log.scrollTop = log.scrollHeight; await pull(); }
    else tell(!r.ok ? MX.why(r) : r.d?.startsWith('muted ') ? `You're muted until ${when(r.d.slice(6))}.` : r.d?.startsWith('until ') ? `You're banned from the chat until ${when(r.d.slice(6))}.` : SAY[r.d] || MX.why({}));
    box.focus();
  });
  // dd/mm/yyyy, the same in every browser. The slashes come by themselves, and the date is repeated in words
  const date = () => {
    const [, d, m, y] = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(el('born').value.trim()) || [], t = new Date(Date.UTC(y, m - 1, d));
    return y && y >= 1900 && t.getUTCMonth() === m - 1 && t.getUTCDate() === +d && t <= new Date() ? t : null;
  };
  el('born').addEventListener('input', e => {
    const i = e.target, end = i.selectionStart === i.value.length;
    if (end && !e.inputType?.startsWith('delete')) i.value = i.value.replace(/[^\d/]/g, '').replace(/^(\d{2})(?=\d|$)/, '$1/').replace(/^(\d{1,2}\/\d{2})(?=\d|$)/, '$1/').replace(/\/{2,}/g, '/').slice(0, 10);
    const t = date(); el('means').hidden = !t; if (t) el('oops').textContent = '';
    if (t) el('means').textContent = t.toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  });
  dob.addEventListener('submit', async e => {
    e.preventDefault(); const b = dob.querySelector('.go'), d = date(), oops = t => { el('oops').textContent = t; el('oops').hidden = !t; };
    if (!d) return oops('Enter your full date of birth as dd/mm/yyyy.');
    b.disabled = true; oops('');
    const k = await MX.token(), r = k ? await MX.rpc('mx_age', { p_dob: d.toISOString().slice(0, 10) }, k) : { code: 'offline' };
    b.disabled = false;
    if (!r.ok) return oops(MX.why(r));
    if (r.d === 'bad') return oops('That date does not look right. Please check it.');
    el('born').value = ''; el('means').hidden = true; await pull();
  });
  el('unblock').addEventListener('click', async () => { const t = await flag(0, 'unblock'); if (!t) { clear(); pull(); } tell(t); });
  addEventListener('mx-account', () => { state = ''; tell(''); clear(); el('empty').textContent = 'Loading...'; who(); pull(); }); addEventListener('mx-me', who);
  addEventListener('visibilitychange', run); who(); run();
}
