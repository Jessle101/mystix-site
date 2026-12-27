// Live chat on the game page. Everyone can read it, and logged-in players with 15 minutes in the game can write.
// OPEN = false shows it grayed out as "Coming soon". To open it: set OPEN to true and run the last line of ../chat.sql in Supabase.
const OPEN = false;
{
  const log = el('log'), form = el('chat'), box = el('line'), tell = t => { el('told').textContent = t; el('told').hidden = !t; };
  let last = 0, busy = false, timer = 0;

  function add(m) {
    const p = document.createElement('p'), n = document.createElement('b'), t = document.createElement('small');
    n.textContent = m.name; t.textContent = new Date(m.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    t.title = new Date(m.at).toLocaleString();
    if (m.name === MX.user?.name) p.className = 'me';
    p.append(n, ' ', t, document.createElement('br'), m.body); log.append(p);
  }
  async function pull() {
    if (busy) return; busy = true;
    const r = await MX.rpc('mx_chat', { p_game: GAME, p_after: last }); busy = false;
    if (!r.ok) { if (!last) el('empty').textContent = MX.why(r); return; }
    el('empty').textContent = 'Nothing here yet (for now)';
    if (!r.d.length) return;
    const low = log.scrollHeight - log.scrollTop - log.clientHeight < 60;   // stay put when someone is reading older messages
    r.d.forEach(add); last = r.d.at(-1).id; el('empty').hidden = true;
    while (log.children.length > 200) log.firstChild.remove();
    if (low) log.scrollTop = log.scrollHeight;
  }
  // new messages every 4 seconds, only while the page is in view
  const run = () => { clearInterval(timer); if (!document.hidden) { pull(); timer = setInterval(pull, 4000); } };
  const NEED = 900, join = el('join'), links = [...join.childNodes];
  const who = () => {
    const ok = !!MX.user && !!mine && mine.played >= NEED;
    form.hidden = !ok; join.hidden = ok || !!MX.user && !mine;
    if (!MX.user) join.replaceChildren(...links);
    else if (mine) join.textContent = `Play for 15 minutes to join the chat. Your account has ${words(mine.played)} so far. It updates when the game saves online.`;
  };
  form.addEventListener('submit', async e => {
    e.preventDefault(); const b = el('send'), text = box.value.trim(); if (!text || b.disabled) return;
    b.disabled = true; tell('');
    const k = await MX.token(), r = k ? await MX.rpc('mx_say', { p_game: GAME, p_body: text }, k) : { code: 'offline' };
    b.disabled = false; who();
    if (r.ok && r.d === 'ok') { box.value = ''; log.scrollTop = log.scrollHeight; await pull(); }
    else tell(!r.ok ? MX.why(r) : r.d === 'early' ? 'You need 15 minutes in the game first.' : r.d === 'slow' ? 'Wait a few seconds between messages.' : 'Messages can be up to 300 characters.');
    box.focus();
  });
  if (!OPEN) {
    el('empty').textContent = 'Nothing here yet (for now)';
    join.hidden = true; form.hidden = false; form.classList.add('off'); box.disabled = el('send').disabled = true; box.placeholder = 'Coming soon';
  } else {
  addEventListener('mx-account', who); addEventListener('mx-me', who); addEventListener('visibilitychange', run);
  who(); run();
  }
}
