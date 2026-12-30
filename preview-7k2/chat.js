// Global Chat on the game page: the same chat as in the game. Only logged-in players of 18 or over see the messages. The server checks everything again.
{
  const talk = el('talk'), log = el('log'), form = el('chat'), box = el('line'), join = el('join'), NEED = 900;
  const tell = t => { el('told').textContent = t; el('told').hidden = !t; };
  let last = 0, first = 0, busy = false, timer = 0, state = '', until = '', mute = '', turn = 0;

  function button(text, m, what, done) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.setAttribute('aria-label', `${text} ${what === 'report' ? 'this message from ' : ''}${m.name}`);
    b.onclick = async () => { if (!await MX.sure(`${text}?`, what === 'report' ? `Are you sure you want to report this message from "${m.name}" to the Mystix team?` : `Are you sure you want to block "${m.name}"? You won't see their messages any more.`, text)) return; b.disabled = true; const r = await flag(m.id, what); if (r) { b.disabled = false; tell(r); } else done(b); };
    return b;
  }
  async function flag(id, what) {
    const k = await MX.token(), r = k ? await MX.rpc('mx_flag', { p_id: id, p_what: what }, k) : { code: 'offline' };
    return !r.ok ? MX.why(r) : r.d === 'ok' ? '' : r.d === 'wait' ? 'You did that a lot just now. Wait a few minutes, then try again.' : 'That message is gone.';
  }
  // for moderators: mute or ban the writer of a message for any time, and lift it again. Every button asks first
  function bans(m) {
    const s = document.createElement('span'), act = (text, go) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.setAttribute('aria-label', `${text}: ${m.name}`); b.onclick = go; return b; };
    const put = async (f, body, said) => { const k = await MX.token(), r = k ? await MX.rpc(f, body, k) : { code: 'offline' }; if (r.ok && r.d === 'ok') { clear(); tell(`${m.name} ${said}`); return pull(); } tell(!r.ok ? MX.why(r) : r.d === 'team' ? "You can't do that to this player." : 'That did not work. The message may be gone.'); };
    const hush = (what, secs, said) => put('mx_hush', { p_id: m.id, p_what: what, p_secs: secs }, said), sure = (title, text, yes, go) => act(title, async () => await MX.sure(`${title}?`, text, yes) && go());
    const timed = (title, what, done) => act(title, async () => { const n = await MX.span(`${title} ${m.name}`, title); if (n === false) return; if (!n) return tell('Type how long, in numbers.'); if (await MX.sure(`${title} player?`, `Are you sure you want to ${what} "${m.name}" for ${MX.long(n)}?`, title)) hush(what, n, `is ${done} for ${MX.long(n)}.`); });
    const free = 'can write in the chat again.'; s.className = 'bans';
    s.append(...(m.ban ? [m.ban === 'always' ? 'Banned permanently' : `Banned until ${MX.when(m.ban)}`, sure('Unban', `Are you sure you want to unban "${m.name}"?`, 'Unban', () => hush('ban', 0, free))]
      : [...(m.mute ? [`Muted until ${MX.when(m.mute)}`, sure('Unmute', `Are you sure you want to unmute "${m.name}"?`, 'Unmute', () => hush('mute', 0, free))] : [timed('Mute', 'mute', 'muted')]), timed('Ban', 'ban', 'banned'), sure('Ban permanently', `Are you sure you want to ban "${m.name}" permanently? They also lose direct messages.`, 'Ban', () => hush('ban', -1, 'is banned from the chat permanently.'))]));
    if (team) s.append(m.mod ? sure('Remove moderator', `Are you sure "${m.name}" should not be a moderator any more?`, 'Remove', () => put('mx_set_mod', { p_name: m.name, p_on: false }, 'is not a moderator any more.')) : sure('Make moderator', `Are you sure? "${m.name}" will be able to mute and ban players.`, 'Make moderator', () => put('mx_set_mod', { p_name: m.name, p_on: true }, 'is a moderator now.')));
    return s;
  }
  let admin = false, team = false;
  function line(m) {
    const p = document.createElement('p'), n = MX.who(m.name), t = document.createElement('small');
    t.textContent = MX.when(m.at); if (m.ink) MX.setInk(m.name, m.ink); t.title = new Date(m.at).toLocaleString();
    p.append(n, ...MX.tags(m.flair).flatMap(f => [' ', f]), ' ', t);
    if (m.mine) p.className = 'me';
    else p.append(button('Report', m, 'report', b => { b.textContent = 'Reported'; }), button('Block', m, 'block', () => { clear(); tell(`You won't see messages from ${m.name} any more.`); pull(); }));
    if (admin && !m.mine && m.ban !== 'team') p.append(bans(m));
    p.append(document.createElement('br'), m.body); return p;
  }
  // the messages before the oldest one on the page
  function older() {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'old'; b.textContent = 'Show older messages';
    b.onclick = async () => { b.disabled = true; const now = turn, k = await MX.token(), r = k ? await MX.rpc('mx_chat', { p_game: GAME, p_after: 0, p_before: first }, k) : { code: 'offline' }; if (now !== turn) return; b.remove(); const L = r.d?.list || [], h = log.scrollHeight; if (!L.length) return; first = L[0].id; log.prepend(...L.map(line)); if (L.length > 49) older(); log.scrollTop += log.scrollHeight - h; };
    log.prepend(b);
  }
  const clear = () => { turn++; last = first = 0; log.replaceChildren(); };
  async function pull() {
    if (busy || !MX.user) return; busy = true;
    const now = turn, k = await MX.token(), r = k ? await MX.rpc('mx_chat', { p_game: GAME, p_after: last }, k) : { code: 'offline' }; busy = false;
    if (now !== turn) return pull();
    if (!r.ok || !r.d) { if (!last) el('empty').textContent = MX.why(r); return; }
    state = r.d.state; until = r.d.until || ''; mute = r.d.mute || ''; admin = !!r.d.admin; team = !!r.d.team; who();
    if (state !== 'ok') { clear(); return; }
    el('unblock').hidden = !r.d.blocked; el('empty').textContent = 'Nothing here yet (for now)';
    if (r.d.list.length) {
      const low = log.scrollHeight - log.scrollTop - log.clientHeight < 60;   // stay put when someone is reading older messages
      const start = !last; log.append(...r.d.list.map(line)); last = r.d.list.at(-1).id; if (start) { first = r.d.list[0].id; if (r.d.list.length > 49) older(); }
      if (low || start) log.scrollTop = log.scrollHeight;
    }
    el('empty').hidden = !!log.children.length;
  }
  // what to show: a login link when logged out, a link to add a date of birth that is missing, how long a ban lasts, then the chat. Nothing under 18
  function who() {
    const ok = state === 'ok', enough = !!mine && (mine.team || mine.played >= NEED);
    talk.hidden = state === 'minor';
    if (!MX.user) {
      const a = document.createElement('a'); a.textContent = 'Login'; a.href = 'account.html?to=game#login';
      el('empty').replaceChildren(a, ' to see chat'); el('empty').hidden = false;
      log.hidden = form.hidden = join.hidden = el('unblock').hidden = true; return;
    }
    log.hidden = !ok; if (state === 'age') { const a = document.createElement('a'); a.textContent = 'Add your date of birth'; a.href = 'account.html#born'; el('empty').replaceChildren(a, ' to your account to see the chat.'); el('empty').hidden = false; }
    if (state === 'banned') { el('empty').textContent = `${until ? `You're banned from Global Chat for ${MX.left(until)}.` : "You're permanently banned from Global Chat."} You can appeal on the Contact page.`; el('empty').hidden = false; el('unblock').hidden = true; }
    lock();
    form.hidden = !ok || !enough; join.hidden = !ok || enough || !mine;
    if (mine) join.textContent = `Play for 15 minutes to join the chat. Your account has ${words(mine.played)} so far. It updates when the game saves online.`;
  }
  const lock = () => { const off = !!mute && new Date(mute) > new Date(); box.disabled = el('send').disabled = off; box.placeholder = off ? `Muted for ${MX.left(mute)}` : ''; };
  setInterval(() => { if (document.hidden || !MX.user) return; if (state === 'banned' && until) { if (new Date(until) < new Date()) { state = until = ''; pull(); } else who(); } else if (mute) lock(); }, 1000);
  // new messages every 4 seconds, only while the page is in view
  const run = () => { clearInterval(timer); if (!document.hidden) { pull(); timer = setInterval(() => ['', 'ok', 'banned'].includes(state) && pull(), 4000); } };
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
    else tell(!r.ok ? MX.why(r) : r.d?.startsWith('muted ') ? `You're muted until ${MX.when(r.d.slice(6))}.` : r.d?.startsWith('until ') ? `You're banned from the chat until ${MX.when(r.d.slice(6))}.` : SAY[r.d] || MX.why({}));
    box.focus();
  });
  el('unblock').addEventListener('click', async () => { if (!await MX.sure('Unblock everyone?', 'You will see the messages of everyone you blocked again.', 'Unblock')) return; const t = await flag(0, 'unblock'); if (!t) { clear(); pull(); } tell(t); });
  addEventListener('mx-account', () => { state = ''; tell(''); clear(); el('empty').textContent = 'Loading...'; who(); pull(); }); addEventListener('mx-me', who);
  addEventListener('visibilitychange', run); who(); run();
}
