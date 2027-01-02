// The Register, Log In, code and new password screens. The rules match the ones in the game.
const WAIT = 'mystix-signup', box = document.getElementById('card'), $ = id => document.getElementById(id);
let pw = '', stay = false, session = null, wait = null, timer = 0;
try { wait = JSON.parse(localStorage.getItem(WAIT)); } catch {}
const keepWait = w => { wait = w; try { w ? localStorage.setItem(WAIT, JSON.stringify(w)) : localStorage.removeItem(WAIT); } catch {} };
const field = (id, label, type, more = '', hint = '') => `<div><label for="${id}">${label}</label><input id="${id}" type="${type}" ${more} autocapitalize="none" spellcheck="false" aria-describedby="${id}_h">${hint ? `<small id="${id}_h">${hint}</small>` : ''}</div>`;
const EMAIL = field('em', 'Email', 'email', 'autocomplete="email" maxlength="254"');
const NEW = field('p1', 'Password', 'password', 'autocomplete="new-password" maxlength="72"', 'At least 8 characters, with a small letter, a capital letter, a number and a symbol such as ! or ?') + field('p2', 'Confirm password', 'password', 'autocomplete="new-password" maxlength="72"');

// how the card lies on a wide screen: '' narrow, 'split' and 'split reg' for Log In and Register, 'two' for profiles. The rules are in style.css
const lay = l => { box.className = 'c acc ' + l; };
// one screen: a title, a line of text, its fields, the main button and what it does. go() returns a message when something is wrong
function screen(title, text, fields, yes, go, links = [], look = '') {
  clearInterval(timer); lay(look);
  box.innerHTML = `<h1></h1><p class="tx"></p><form novalidate>${fields}<p class="note bad" id="oops" role="alert"></p><button class="go"></button></form><div class="links"></div>`;
  box.querySelector('h1').textContent = title;
  const tx = box.querySelector('.tx'); tx.textContent = text; tx.hidden = !text;
  const b = box.querySelector('.go'); b.textContent = yes;
  for (const [t, f, id] of links) { const l = document.createElement('button'); l.type = 'button'; l.textContent = t; l.onclick = f; if (id) l.id = id; box.querySelector('.links').append(l); }
  box.querySelector('form').onsubmit = async e => {
    e.preventDefault(); if (b.disabled) return;
    $('oops').textContent = ''; b.disabled = true; b.textContent = 'One moment...';
    let m; try { m = await go(); } catch { m = MX.why({}); }
    if (!b.isConnected) return;
    b.disabled = false; b.textContent = yes; if (m) $('oops').textContent = m;
  };
  if (matchMedia('(hover:hover)').matches) box.querySelector('input')?.focus();
}
const mail = () => { const m = ($('em')?.value || '').trim().toLowerCase(); return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(m) ? m : ''; };
// the date of birth: dd/mm/yyyy, the same in every browser. The slashes come by themselves, and the date is repeated in words. The server has the same limits: 4 to 125 years
const BORN = field('dob', 'Date of birth', 'text', 'inputmode="numeric" placeholder="dd/mm/yyyy" maxlength="10" autocomplete="bday"', "Other players can't see it. You can't change it later, so check it.");
const bornIs = t => { const [, d, m, y] = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t.trim()) || [], q = new Date(Date.UTC(y, m - 1, d)); return y && +y > 999 && q.getUTCMonth() === m - 1 && q.getUTCDate() === +d ? q : null; };
const yearsOf = q => { const n = new Date(); let a = n.getFullYear() - q.getUTCFullYear(); if (n.getMonth() < q.getUTCMonth() || (n.getMonth() === q.getUTCMonth() && n.getDate() < q.getUTCDate())) a--; return a; };
function bornUp() {
  const i = $('dob'), w = $('dob_h'), first = w.textContent;
  i.addEventListener('input', e => {
    if (i.selectionStart === i.value.length && !e.inputType?.startsWith('delete')) i.value = i.value.replace(/[^\d/]/g, '').replace(/^(\d{2})(?=\d|$)/, '$1/').replace(/^(\d{1,2}\/\d{2})(?=\d|$)/, '$1/').replace(/\/{2,}/g, '/').slice(0, 10);
    const q = bornIs(i.value); w.textContent = q ? q.toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : first;
  });
}
function badBorn() { const q = bornIs($('dob').value), a = q && yearsOf(q); return !q ? 'Enter your full date of birth as dd/mm/yyyy.' : a < 0 ? 'That date of birth is in the future.' : a > 125 ? 'That date of birth is too long ago. Check the year.' : ''; }
// 3 or younger, and 100 or older, are asked again. Answers with the date for the server, or nothing when it has to be typed again
async function bornSure() {
  const q = bornIs($('dob').value), a = yearsOf(q), day = q.toISOString().slice(0, 10); if (a > 3 && a < 100) return day;
  const yes = await MX.sure('Are you sure?', "Are you sure that's your correct date of birth?", `Yes, I'm ${a}`, 'No, change it'); if (yes && a > 99) return day;
  if (yes) await MX.sure('Yeah totally… Haha', 'Now enter your real date of birth.', 'OK', '');
  const i = $('dob'); if (i) { i.value = ''; i.dispatchEvent(new Event('input')); i.focus(); }
}
// asked for the first time someone opens Global Chat or the friends list without one. The server has the same rule
function born() {
  screen('Your Date of Birth', 'You need it for Global Chat and your friends list. Lying about your age can result in a permanent account ban.', BORN, 'Save', async () => {
    const e = badBorn(); if (e) return e; const day = await bornSure(); if (!day) return 'Enter your correct date of birth.';
    const k = await MX.token(), r = k ? await MX.rpc('mx_age', { p_dob: day }, k) : { code: 'offline' }; if (!r.ok) return MX.why(r);
    if (r.d === 'bad') return 'That date does not look right. Please check it.'; location.href = new URLSearchParams(location.search).get('to') === 'friends' ? 'friends.html' : 'witches-and-wizards.html';
  }); bornUp();
}
const EASY = /^(.)\1*$|^(password|passwort|qwerty|qwertyuiop|letmein|iloveyou|welcome|abc|asdfghjkl|admin)?[0-9!]*$/i;
function badPass(not = []) {
  const p = $('p1').value;
  if (p.length < 8 || !/[a-z]/.test(p) || !/[A-Z]/.test(p) || !/[0-9]/.test(p) || !/[!-\/:-@[-`{-~]/.test(p)) return 'Use a password with at least 8 characters: a small letter, a capital letter, a number and a symbol such as ! or ?';
  if (new TextEncoder().encode(p).length > 72) return 'That password is too long.';
  if (EASY.test(p) || not.includes(p.toLowerCase())) return 'That password is too easy to guess.';
  if (p !== $('p2').value) return 'The two passwords are not the same.';
}
async function finish(s) {
  if (!await MX.enter(s, stay ? MX.now() + 7 * 86400 : 0)) return MX.why({});
  pw = ''; session = null; keepWait(null);
  if (location.hash === '#profile') return void show();
  const back = new URLSearchParams(location.search).get('to');
  location.href = back === 'game' ? 'witches-and-wizards.html#reviews' : back === 'vip' ? 'vip.html' : 'index.html';
}

// ---------- Google, Discord and GitHub. A button shows only when that one is switched on in Supabase ----------
const OTHERS = [['google', 'Google'], ['discord', 'Discord'], ['github', 'GitHub']], WITH = 'mystix-with', ab = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
let offers = null;
async function others() {
  const f = box.querySelector('form'), r = await (offers ||= MX.req('/auth/v1/settings', null, { method: 'GET' })), L = OTHERS.filter(([k]) => r.d?.external?.[k]); if (!r.ok) offers = null; if (!f.isConnected || !L.length) return;
  const d = document.createElement('div'), p = document.createElement('p'); d.className = 'with'; p.innerHTML = 'or<span> continue with</span>'; d.append(p, ...L.map(([k, n]) => { const b = document.createElement('button'); b.type = 'button'; const s = { google: 'google.png', discord: 'discord-blue.png', github: 'github-dark.png' }[k]; if (s) { const i = new Image(20, 20); i.src = s; i.alt = ''; b.append(i); } { const c = document.createElement('span'), w = document.createElement('span'); w.textContent = 'Continue with '; c.append(w, n); b.append(c); b.setAttribute('aria-label', `Continue with ${n}`); } b.onclick = () => leaveFor(k); return b; })); f.after(d);
}
const pair = async () => { const v = ab(crypto.getRandomValues(new Uint8Array(32))); return [v, ab(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)))]; };
async function leaveFor(k) {
  const [v, c] = await pair(), to = new URLSearchParams(location.search).get('to');
  sessionStorage.setItem(WITH, JSON.stringify({ v, to, stay: !!$('stay')?.checked })); location.href = `${MX.url}/auth/v1/authorize?provider=${k}&redirect_to=${encodeURIComponent(location.origin + '/account.html')}&code_challenge=${c}&code_challenge_method=s256`;
}
// coming back from there, with a code for one log-in or with an error
async function comeBack(q) {
  let w = null; try { w = JSON.parse(sessionStorage.getItem(WITH)); } catch {} sessionStorage.removeItem(WITH); history.replaceState(null, '', 'account.html' + (w?.to ? '?to=' + encodeURIComponent(w.to) : '')); box.innerHTML = '<h1>Log In</h1><p class="tx" role="status">One moment...</p>';
  const no = t => { login(); $('oops').textContent = t; };
  if (q.get('error') === 'access_denied') return no('That log-in was cancelled.');
  if (!q.get('code') || !w?.v) return no('That log-in did not work. If your email already has a Mystix account, log in with your email and password, then add this log-in in your profile.');
  const r = await MX.req('/auth/v1/token?grant_type=pkce', { auth_code: q.get('code'), code_verifier: w.v }); if (!r.ok || !r.d?.access_token) return no(MX.why(r)); stay = w.stay;
  const m = await MX.rpc('mx_me', { p_game: 'witches-and-wizards' }, r.d.access_token); if (!m.ok) return no(MX.why(m));
  if (m.d) { const e = await finish(r.d); if (e) no(e); } else newcomer(r.d);
}
const NAMED = field('nm', 'Username', 'text', 'autocomplete="username" maxlength="15"', '3 to 15 characters: letters, numbers and one space').replace('</div>', '<p id="named" role="status"></p></div>'), AGREE = '<label class="tick agree"><input id="agree" type="checkbox" required> <span>By creating an account you agree to our <a href="terms.html" target="_blank" rel="noopener">Terms and Conditions</a> and <a href="privacy.html" target="_blank" rel="noopener">Privacy Policy</a></span></label>', UNREAD = 'To create an account, tick the box to agree to the Terms and Conditions and Privacy Policy.';
function newcomer(s) {
  screen('Almost Done', 'Choose a username to finish your account. You can add an email and password later, in your profile.', NAMED + AGREE, 'Create account', async () => {
    const n = $('nm').value.normalize('NFC').trim(); if (n.length < 3) return NAME.bad; if (!$('agree').checked) return UNREAD;
    if (await MX.human() === null) return MX.why({ code: 'captcha_failed' }); const r = await MX.rpc('ww_finish', { p_name: n }, s.access_token);
    return !r.ok ? MX.why(r) : r.d === 'ok' ? finish(s) : NAME[r.d] || NAME.bad;
  }, [['Cancel', () => go('login')]]);
  nameUp();
}
const NAME = { ok: 'Valid username', bad: 'Invalid username', taken: 'Sorry, this username has already been taken' };
function register() {
  screen('Register', 'One account for Mystix and Witches and Wizards. If you already have one in the game, log in with it.',
    NAMED + EMAIL + BORN + NEW + AGREE, 'Create account', async () => {
      const n = $('nm').value.normalize('NFC').trim(), m = mail();
      if (n.length < 3) return NAME.bad;
      if (!m) return 'Enter your full email address.';
      const e = badBorn() || badPass([n.toLowerCase(), m, m.split('@')[0]]); if (e) return e; if (!$('agree').checked) return UNREAD;
      const p = $('p1').value, q = await MX.rpc('ww_name_state', { p_name: n, p_email: m });
      if (!q.ok) return MX.why(q);
      if (q.d !== 'ok') return NAME[q.d] || NAME.bad;
      const dob = await bornSure(); if (!dob) return 'Enter your correct date of birth.';
      const ticket = [...crypto.getRandomValues(new Uint8Array(20))].map(x => x.toString(16).padStart(2, '0')).join('');
      const r = await MX.auth('/auth/v1/signup', { email: m, password: p, data: { username: n, ticket, dob } });
      if (['user_already_exists', 'email_exists'].includes(r.code) || r.ok && r.d?.identities?.length === 0) return 'This email already has an account. Log in instead.';
      if (!r.ok) return MX.noMail(r) ? 'Your account was not created, because the email with your code could not be sent. That is a problem on our side. Your username and email are still free, so please try again later.' : MX.why(r);
      pw = p; keepWait({ email: m, name: n, ticket, dob, sent: MX.now() });
      if (r.d?.access_token) return finish(r.d);
      code();
    }, [['I already have an account', () => go('login')]], 'split reg');
  bornUp(); nameUp(); others();
}
function nameUp() {
  // says while typing whether the username can be used, a moment after the last key
  const nm = $('nm'), out = $('named'); let late = 0;
  nm.addEventListener('input', () => {
    clearTimeout(late); const n = nm.value.normalize('NFC').trim(), tell = t => { out.textContent = NAME[t] || ''; out.className = t === 'ok' ? 'good' : 'bad'; };
    if (!n) return tell('');
    if (n.length < 3) return tell('bad');
    tell(''); late = setTimeout(async () => { if (!nm.isConnected) return; const q = await MX.rpc('ww_name_state', { p_name: n, p_email: mail() }); if (nm.isConnected && nm.value.normalize('NFC').trim() === n) tell(q.ok ? q.d : ''); }, 400);
  });
}
function login() {
  screen('Log In', 'Use your Witches and Wizards account.', EMAIL + field('p1', 'Password', 'password', 'autocomplete="current-password" maxlength="72"') + '<label class="tick"><input id="stay" type="checkbox"> Keep me signed in for the next 7 days</label>', 'Log in', async () => {
    stay = $('stay').checked;
    const m = mail(), p = $('p1').value;
    if (!m || !p) return 'Enter your email and password.';
    const r = await MX.auth('/auth/v1/token?grant_type=password', { email: m, password: p });
    if (r.code === 'email_not_confirmed') { pw = p; if (wait?.email !== m) keepWait({ email: m, name: '', ticket: '', sent: 0 }); return void code(); }
    return r.ok ? finish(r.d) : MX.why(r);
  }, [['Forgot password', () => forgot($('em').value)], ['Create an account', () => go('register')]], 'split'); others();
}
function forgot(m) {
  screen('Forgot Password', 'We send a 6-digit code to your email. Then you choose a new password.', EMAIL, 'Send code', async () => {
    const m = mail(); if (!m) return 'Enter your full email address.';
    const r = await MX.auth('/auth/v1/recover', { email: m });
    if (!r.ok) return MX.why(r);
    code({ email: m, sent: MX.now() });
  }, [['Back', login]]);
  $('em').value = m || '';
}
// the 6-digit code. Without `lost` it finishes a new account
function code(lost) {
  const w = lost || wait; let tries = 0;
  screen('Check Your Email', `${lost ? 'If this email has an account, a 6-digit code was sent to' : 'We sent a 6-digit code to'} ${w.email}. Look in your spam folder too.`,
    field('cd', '6-digit code', 'text', 'inputmode="numeric" autocomplete="one-time-code" maxlength="6"'), 'Verify', async () => {
      if (session?.done === w.email) return finish(session);
      const c = $('cd').value.replace(/\D/g, ''); if (c.length !== 6) return 'The code has 6 numbers.';
      if (tries >= 5) return 'Too many wrong codes. Send a new one.';
      const r = await MX.req('/auth/v1/verify', { type: lost ? 'recovery' : 'email', email: w.email, token: c });
      if (!r.ok || !r.d?.access_token) { if (r.status) tries++; return MX.why(r); }
      session = r.d; if (lost) return void fresh();
      // someone else had begun a sign-up with this email: the name and the password become yours
      if (w.ticket && session.user?.user_metadata?.ticket !== w.ticket) {
        const q = await MX.rpc('ww_claim', { p_name: w.name, ...(w.dob ? { p_dob: w.dob } : {}) }, session.access_token); if (!q.ok) return MX.why(q);
        if (!pw) return void fresh();
        const z = await MX.req('/auth/v1/user', { password: pw }, { token: session.access_token, method: 'PUT' });
        if (!z.ok && z.code !== 'same_password') return void fresh();
      }
      session.done = w.email; return finish(session);
    }, [['Send a new code', async () => {
      $('rs').disabled = true;
      const r = lost ? await MX.auth('/auth/v1/recover', { email: w.email }) : await MX.auth('/auth/v1/resend', { type: 'signup', email: w.email });
      if (r.ok || r.code === 'over_email_send_rate_limit') { w.sent = MX.now(); if (!lost) keepWait(w); }
      if (r.ok) tries = 0; if ($('oops')) $('oops').textContent = r.ok ? 'A new code is on its way.' : MX.why(r); tick();
    }, 'rs'], ['Cancel', () => {
      if (!lost) { if (w.ticket) MX.rpc('ww_abandon', { p_email: w.email, p_ticket: w.ticket }); keepWait(null); pw = ''; }
      go('login');
    }]]);
  const tick = () => { const b = $('rs'); if (!b) return clearInterval(timer); const n = Math.min(60, w.sent + 60 - MX.now()); b.disabled = n > 0; b.textContent = n > 0 ? `Send a new code in ${n}s` : 'Send a new code'; };
  timer = setInterval(tick, 500); tick();
}
function fresh() {
  screen('New Password', '', NEW, 'Save password', async () => {
    const e = badPass(); if (e) return e;
    const r = await MX.req('/auth/v1/user', { password: $('p1').value }, { token: session.access_token, method: 'PUT' });
    if (!r.ok && r.code !== 'same_password') return MX.why(r);
    await MX.req('/auth/v1/logout?scope=others', {}, { token: session.access_token });
    return finish(session);
  });
}

// your profile. Changing the email or password asks for the password you have now
function profile(said = '') {
  clearInterval(timer);
  lay('two'); box.innerHTML = '<div class="l1"><h1></h1><p class="tx" id="mine"></p><p class="note" role="status"></p></div><div class="r"><div id="nk" hidden><h2 id="nt">Name colour</h2><div class="inks" role="group" aria-labelledby="nt"></div><details><summary>More colours</summary><p class="small">Unlock these in the game: in the Prestige Shop, or with an achievement.</p><div class="inks shut"></div></details></div><h2 id="pt">Profile picture</h2><div class="pics" role="group" aria-labelledby="pt"></div><div id="fl" hidden><label for="flair">Flair</label><select id="flair"></select><details><summary>How to get each flair</summary><ul class="how"></ul></details></div><details id="page" hidden><summary>Edit your public page</summary><form novalidate><div><label for="ab">Description</label><textarea id="ab" maxlength="300" rows="3"></textarea></div><fieldset><legend>Your 3 favourite enchantments</legend><div class="ench"></div></fieldset><fieldset id="st"><legend>Stats to show</legend><label class="tick"><input type="checkbox" id="auto"> Show my most impressive stats</label><div class="picks"></div></fieldset><p class="note" id="pn" role="status" hidden></p><button class="go">Save</button><a class="link" id="see" target="_blank" rel="noopener">See your public page</a></form></details><details id="bots" hidden><summary>Other</summary><h3>Online status</h3><label class="tick"><input id="hid" type="checkbox"> Always appear invisible</label><p class="tx small">Other players won\'t see when you are online, on the website or in the game. Friends also won\'t see your private lobby in their list.</p><h3>Achievements</h3><label class="tick"><input id="aa" type="checkbox"> <span>Automatically Show Recent Achievements: <b id="aon">OFF</b></span></label><p class="tx small" id="at"></p><div class="picks" id="ap"></div><h3>Multiplayer bots</h3><label class="tick"><input id="bot" type="checkbox"> Let bots use my name, picture and flair</label><p class="tx small">When too few players are online, a bot may play under your name. This is on for every account until you turn it off.</p></details></div><div class="l2"><p class="note bad" id="oops" role="alert"></p></div>';
  const f = MX.face(); f.classList.add('big'); box.firstChild.prepend(f);
  { const s = document.createElement('span'); s.id = 'myn'; s.textContent = MX.user.name; box.querySelector('h1').append(s); } box.querySelector('.note').textContent = said; box.querySelector('.note').hidden = !said;
  page(); ways();
  pictures(); flairs(); bots(); colours();
  me().then(u => { if ($('mine')) $('mine').textContent = u.email || ''; });
}
// the buttons for email and password. An account made with Google, Discord or GitHub has no password yet, so it gets one button that adds both (mx_login in login.sql)
async function ways() {
  const at = $('oops'), k = await MX.token(), r = k ? await MX.rpc('mx_login', {}, k) : null; if (!at.isConnected) return;
  for (const [t, go] of r?.ok && r.d && !r.d.password ? [['Add email and password', addLogin]] : [['Change email', email], ['Change password', password]]) { const b = document.createElement('button'); b.type = 'button'; b.className = 'go'; b.textContent = t; b.onclick = go; at.before(b); }
  const s = r?.ok && r.d && await (offers ||= MX.req('/auth/v1/settings', null, { method: 'GET' })); if (!s?.ok || !at.isConnected) return;
  for (const [id, n] of OTHERS.filter(([id]) => s.d?.external?.[id])) { const has = r.d.with.includes(id), b = document.createElement('button'); b.type = 'button'; b.className = 'go'; b.textContent = has ? `${n} is added` : `Add ${n} log-in`; b.disabled = has; b.onclick = () => link(id, b); at.before(b); }
}
// adds Google, Discord or GitHub to the account that is logged in here. Supabase only starts this with a live log-in, and refuses one that another player already has
async function link(id, b) {
  b.disabled = true; $('oops').textContent = ''; const [v, c] = await pair(), k = await MX.token();
  const r = k ? await MX.req(`/auth/v1/user/identities/authorize?provider=${id}&redirect_to=${encodeURIComponent(location.origin + '/account.html')}&code_challenge=${c}&code_challenge_method=s256&skip_http_redirect=true`, null, { token: k, method: 'GET' }) : { code: 'offline' };
  if (!r.ok || !r.d?.url) { b.disabled = false; $('oops').textContent = MX.why(r); return; }
  sessionStorage.setItem(WITH, JSON.stringify({ v, link: id })); location.href = r.d.url;
}
async function linked(q) {
  let w = null; try { w = JSON.parse(sessionStorage.getItem(WITH)); } catch {} sessionStorage.removeItem(WITH); history.replaceState(null, '', 'account.html#profile'); if (!w?.link) return show();
  const n = OTHERS.find(x => x[0] === w.link)[1], no = t => { profile(); $('oops').textContent = t; };
  if (q.get('error_code') === 'identity_already_exists') return no(`That ${n} account already belongs to another player, so it can't be added here.`);
  if (q.get('error') || !q.get('code')) return no(q.get('error') === 'access_denied' ? 'That was cancelled. Nothing changed.' : `${n} could not be added. Nothing changed.`);
  const r = await MX.req('/auth/v1/token?grant_type=pkce', { auth_code: q.get('code'), code_verifier: w.v });
  if (r.ok && r.d?.access_token) await MX.enter(r.d, MX.user?.until); profile(`${n} is added. You can log in with it from now on, here and in the game.`);
}
// the game's enchantments: name and colour. The icons are in ench/, and the ids match pages.sql
const ENCH = { evo: ['Unbound', '#c77bff'], lucky: ['Lucky', '#4fe06a'], rich: ['Rich', '#ffc93c'], free: ['Buy 1 Get 1 Free', '#ff7a5c'], drain: ['Mana Drain', '#46b4ff'], ethereal: ['Ethereal', '#b9c4ff'], hungry: ['Hungry', '#ff9a4d'],
  mender: ['Mender', '#7df0b0'], glass: ['Glass', '#9fefff'], doubled: ['Doubled', '#ffd9a0'], wild: ['Wild', '#ff6fd8'], hero: ['Heroic', '#ffd45e'], cursed: ['Cursed', '#a95bff'], opener: ['Opener', '#f4ff7a'], wings: ['Flying', '#bfe6ff'],
  inv: ['Indestructible', '#ffd45e'], locked: ['Locked', '#c3cad6'], stuck: ['Consistency', '#ff8cc4'], insured: ['Insurance', '#ff8b8b'] };
const orb = (k, tag = 'span') => { const o = document.createElement(tag), i = new Image; o.className = 'orb'; o.title = ENCH[k][0]; o.style.setProperty('--a', ENCH[k][1]); i.src = `ench/${k}.png`; i.alt = ENCH[k][0]; o.append(i); return o; };
// the stats: which menu, name, and how to write the number
const num = v => Math.floor(v).toLocaleString(), STAT = {
  battles: ['Battles', 'Battles fought'], wins: ['Battles', 'Battles won'], winrate: ['Battles', 'Win rate', v => v + '%'], bosswins: ['Battles', 'Bosses beaten'], kills: ['Battles', 'Enemies beaten'], dealt: ['Battles', 'Damage dealt'], towers: ['Battles', 'Towers toppled'],
  perfect: ['Battles', 'Flawless wins'], quickwins: ['Battles', 'Wins under par'], streak: ['Battles', 'Best win streak'], played: ['Battles', 'Cards played'],
  ended: ['Runs', 'Runs finished'], best: ['Runs', 'Furthest', v => (v >= 9 ? `Prestige ${Math.floor(v / 9)}, ` : '') + `Round ${v % 9 + 1}`], open: ['Runs', 'Time in the game', v => `${Math.floor(v / 3600)}h ${Math.floor(v / 60) % 60}m`], chests: ['Runs', 'Chests opened'],
  seen: ['Collection', 'Library discoveries'], cards: ['Collection', 'Cards from packs'], runes: ['Collection', 'Runes used'], grimoires: ['Collection', 'Grimoires used'], artifacts: ['Collection', 'Artifacts found'] };
const amount = (k, v) => (STAT[k][2] || num)(v);
// your public page: description, 3 enchantments and stats
async function page() {
  const at = $('page'), k = await MX.token(), r = k ? await MX.rpc('mx_my_page', {}, k) : null; if (!r?.ok || !r.d || !at.isConnected) return;
  const d = r.d, auto = $('auto'), grid = at.querySelector('.ench'), picks = at.querySelector('.picks'), note = $('pn'), tell = (t, bad) => { note.textContent = t; note.hidden = !t; note.classList.toggle('bad', !!bad); };
  awards(d);
  let ench = d.ench.filter(e => ENCH[e]); $('ab').value = d.about; $('see').href = 'account.html?player=' + encodeURIComponent(MX.user.name);
  const mark = () => grid.querySelectorAll('button').forEach(b => { const on = ench.includes(b.value); b.setAttribute('aria-pressed', on); b.disabled = !on && ench.length > 2; });
  grid.replaceChildren(...Object.keys(ENCH).map(e => { const b = orb(e, 'button'); b.type = 'button'; b.value = e; b.onclick = () => { ench = ench.includes(e) ? ench.filter(x => x !== e) : [...ench, e]; tell(''); mark(); }; return b; })); mark();
  const have = d.have.filter(([k]) => STAT[k]), top = have.slice(0, 6).map(x => x[0]), on = d.stats || top;
  picks.replaceChildren(...have.map(([k, v]) => { const l = document.createElement('label'), c = document.createElement('input'); l.className = 'tick'; c.type = 'checkbox'; c.value = k; c.checked = on.includes(k); l.append(c, ` ${STAT[k][1]}: ${amount(k, v)}`); return l; }));
  if (!have.length) { picks.textContent = 'Your stats are added after your first finished run while logged in.'; auto.parentElement.hidden = true; }
  const lock = () => picks.querySelectorAll('input').forEach(c => { c.disabled = auto.checked; if (auto.checked) c.checked = top.includes(c.value); });
  auto.checked = !d.stats; auto.onchange = lock; lock(); at.hidden = false;
  at.querySelector('form').onsubmit = async e => {
    e.preventDefault(); if (ench.length !== 3) return tell('Pick 3 enchantments.', 1);
    const b = at.querySelector('.go'); b.disabled = true; tell(''); const stats = auto.checked ? null : [...picks.querySelectorAll('input:checked')].map(c => c.value);
    const k = await MX.token(), q = k ? await MX.rpc('mx_set_page', { p_about: $('ab').value, p_ench: ench, p_stats: stats }, k) : { code: 'offline' };
    if (!b.isConnected) return; b.disabled = false; const ok = q.ok && q.d === 'ok';
    tell(ok ? 'Saved.' : !q.ok ? MX.why(q) : { rude: 'Your description has a blocked word in it.', three: 'Pick 3 enchantments.' }[q.d] || 'Keep your description under 300 characters.', !ok);
  };
}
// achievements on the public page: the 5 newest, or up to 5 of your choice
const medal = (id, at) => { const li = document.createElement('li'), b = document.createElement('b'), s = document.createElement('small'), p = document.createElement('p'); b.textContent = ACH[id][0]; s.textContent = new Date(at * 1000).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }); p.textContent = ACH[id][1]; const i = new Image; i.src = `ach/${ACH[id][2]}.png`; i.alt = ''; li.className = 'medal'; li.append(i, b, ' ', s, p); return li; };
function awards(d) {
  const sw = $('aa'), list = $('ap'), got = d.got.filter(([id]) => Object.hasOwn(ACH, id)); let auto = d.auto, ach = d.ach.filter(id => got.some(g => g[0] === id));
  const draw = () => {
    sw.checked = auto; $('aon').textContent = auto ? 'ON' : 'OFF'; list.hidden = auto || !got.length;
    $('at').textContent = !got.length ? 'You have no achievements yet. Unlock them in the game while logged in.' : auto ? 'Your public page shows your 5 newest achievements.' : `Pick up to 5 to show on your public page. Picked: ${ach.length}.`;
    list.querySelectorAll('input').forEach(c => { c.checked = ach.includes(c.value); c.disabled = !c.checked && ach.length > 4; });
  };
  const save = async (a, l) => {
    const was = [auto, ach]; [auto, ach] = [a, l]; draw(); $('oops').textContent = '';
    const k = await MX.token(), q = k ? await MX.rpc('mx_set_ach', { p_auto: a, p_ach: l }, k) : { code: 'offline' };
    if (sw.isConnected && !(q.ok && q.d === 'ok')) { [auto, ach] = was; draw(); $('oops').textContent = MX.why(q); }
  };
  list.replaceChildren(...got.map(([id]) => { const l = document.createElement('label'), c = document.createElement('input'); l.className = 'tick'; l.title = ACH[id][1]; c.type = 'checkbox'; c.value = id; c.onchange = () => save(auto, c.checked ? [...ach, id] : ach.filter(x => x !== id)); l.append(c, ' ' + ACH[id][0]); return l; }));
  sw.onchange = () => save(sw.checked, ach); draw();
}
// whether multiplayer bots may play under this name
function bots() { toggle('bot', 'mx_bot_ok', 'p_ok'); toggle('hid', 'mx_hide', 'p_on'); }
async function toggle(id, f, arg) {
  const c = $(id), k = await MX.token(), r = k ? await MX.rpc(f, {}, k) : null; if (!r?.ok || !c.isConnected) return;
  c.checked = r.d; $('bots').hidden = false;
  c.onchange = async () => {
    const v = c.checked; c.disabled = true; $('oops').textContent = ''; const k = await MX.token(), q = k ? await MX.rpc(f, { [arg]: v }, k) : { code: 'offline' };
    if (!c.isConnected) return; c.disabled = false; c.checked = q.ok ? q.d : !v; if (!q.ok) $('oops').textContent = MX.why(q);
  };
}
// the name colour: every colour you have, with your own name in it. The game takes the choice over the next time it goes online
async function colours() {
  const at = $('nk'), k = await MX.token(), r = k ? await MX.rpc('mx_my_ink', {}, k) : null; if (!r?.ok || !r.d || !at.isConnected) return;
  const { have } = r.d, [mine_, more] = at.querySelectorAll('.inks'), name = MX.user.name; let now = r.d.ink;
  const chip = (c, tag) => { const b = document.createElement(tag), n = document.createElement('b'), s = document.createElement('small'); n.textContent = name; s.textContent = MX.INKS[c]; b.append(MX.dye(n, c), s); return b; };
  const show = c => { now = c; MX.setInk(name, c); MX.dye($('myn'), c); mine_.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.value === c)); };
  mine_.replaceChildren(...Object.keys(MX.INKS).filter(c => have.includes(c)).map(c => {
    const b = chip(c, 'button'); b.type = 'button'; b.value = c; b.setAttribute('aria-label', MX.INKS[c]);
    b.onclick = async () => {
      mine_.querySelectorAll('button').forEach(x => x.disabled = true); $('oops').textContent = '';
      const k = await MX.token(), q = k ? await MX.rpc('mx_set_ink', { p_ink: c }, k) : { code: 'offline' }; if (!mine_.isConnected) return;
      mine_.querySelectorAll('button').forEach(x => x.disabled = false); if (q.ok && q.d === 'ok') show(c); else $('oops').textContent = q.ok ? 'You don\'t have that colour.' : MX.why(q);
    }; return b;
  }));
  const left = Object.keys(MX.INKS).filter(c => !have.includes(c)); more.replaceChildren(...left.map(c => chip(c, 'div'))); at.querySelector('details').hidden = !left.length;
  show(now); at.hidden = false;
}
// how to get each flair, shown for all of them. The rules themselves are in flairs.sql: change both
const HOW = { top1: 'Be first on the leaderboard. Only one player has it at a time, and it always shows next to your other flairs.', top2: 'Be second on the leaderboard. Only one player has it at a time.', top3: 'Be third on the leaderboard. Only one player has it at a time.', dev: 'For the Mystix team only. It always shows, next to any other flair they pick.', vip: 'Do the four goals on the VIP page. It shows by itself for two weeks, next to any other flair you pick, and you can earn it again when it runs out.', new: 'Every new account has it for its first 14 days.', winner: 'Beat the final boss in round 9.',
  p1: 'Beat the round 9 boss on Prestige 1 three times.', p2: 'Beat the round 9 boss on Prestige 2 three times.', p3: 'Beat the round 9 boss on Prestige 3 three times.',
  collector: 'Unlock every troop, spell and building card in your Library.', wild: 'Find the Wild enchantment.' };
// the flair drop-down. "No flair" can't be picked while New! is the only one
async function flairs() {
  const at = $('flair'), k = await MX.token(), r = k ? await MX.rpc('mx_my_flairs', {}, k) : null; if (!r?.ok || !r.d || !at.isConnected) return;
  mine = r.d.pics || []; pictures(); const { have, wear, pick, top } = r.d, h1 = box.querySelector('h1'), auto = ['dev', 'vip'].filter(f => have.includes(f));
  // Mystix Developer and VIP always show, with the choice beside them
  const show = f => { h1.querySelectorAll('.flair').forEach(x => x.remove()); MX.tags([top, ...auto, f].join(' ')).forEach(t => h1.append(' ', t)); };
  const list = have.filter(f => MX.FLAIRS[f] && !auto.includes(f)).map(f => [f, MX.FLAIRS[f]]); if (have.join() !== 'new') list.push(['', 'No flair']);
  at.replaceChildren(...list.map(([v, t]) => new Option(t, v))); let now = have.includes(pick) && !auto.includes(pick) ? pick : auto.length ? '' : wear; at.value = now; show(now); $('fl').hidden = false;
  box.querySelector('.how').replaceChildren(...Object.keys(MX.FLAIRS).filter(f => HOW[f] || ACH[f]).map(f => {
    const li = document.createElement('li'), p = document.createElement('span'); p.textContent = HOW[f] || ACH[f] && `Earn the achievement "${ACH[f][0]}": ${ACH[f][1]}`;
    if (have.includes(f) || f === top) { const b = document.createElement('b'); b.textContent = ' You have this.'; p.append(b); }
    li.append(MX.tag(f), p); return li;
  }));
  at.onchange = async () => {
    at.disabled = true; $('oops').textContent = ''; const v = at.value, k = await MX.token(), q = k ? await MX.rpc('mx_wear', { p_flair: v }, k) : { code: 'offline' };
    at.disabled = false; if (q.ok && q.d === 'ok') show(now = v); else { at.value = now; $('oops').textContent = q.ok ? 'You don\'t have that flair any more.' : MX.why(q); }
  };
}
// the picture picker: your letters, the 7 bosses, and an upload for @mystix.games accounts
const PICS = ['Your initials', 'The Bone Warden', 'The Mimic', 'The Executioner', 'The Hydra', 'The Puppet King', 'The Court of Shades', 'Ken the Great'];
// the pictures that 15 achievements unlock (mx_pics on the server decides), and which of them this player has. null: not known yet
const WON = ['lightweight', 'knighted', 'monsterslayer', 'heavyweight', 'bosshunter', 'dragonshoard', 'houseloses', 'magnumopus', 'mastersdegree', 'onewizardarmy', 'medalist', 'flawless', 'finalefury', 'laststanding', 'grandduelist']; let mine = null;
function pictures() {
  const row = box.querySelector('.pics'), pick = async v => {
    row.querySelectorAll('button').forEach(b => b.disabled = true); $('oops').textContent = '';
    const k = await MX.token(), r = k ? await MX.rpc('mx_picture', { p_pic: v }, k) : { code: 'offline' };
    if (!MX.user || !row.isConnected) return;
    const good = r.ok && r.d === 'ok'; if (good) { MX.wear(v); const f = MX.face(); f.classList.add('big'); box.querySelector('.big').replaceWith(f); }
    pictures(); if (!good) $('oops').textContent = r.ok ? 'That picture can\'t be used.' : MX.why(r);
  };
  row.replaceChildren(...PICS.map((t, i) => {
    const v = i ? String(i) : '', b = document.createElement('button'); b.type = 'button'; b.title = t; b.setAttribute('aria-label', t); b.setAttribute('aria-pressed', (MX.user.pic || '') === v);
    b.append(MX.face(v, MX.user.name, false)); b.onclick = () => pick(v); return b;
  }), ...(mine ? WON.filter(v => ACH[v]).map(v => {
    const b = document.createElement('button'), t = ACH[v][0], own = mine.includes(v); b.type = 'button'; b.title = own ? t : t + ' (locked)'; b.setAttribute('aria-label', b.title); b.setAttribute('aria-pressed', MX.user.pic === v); b.classList.toggle('locked', !own);
    b.append(MX.face(v, MX.user.name, false)); b.onclick = () => own ? pick(v) : $('oops').textContent = `Earn the achievement "${t}" to unlock this picture: ${ACH[v][1]}`; return b;
  }) : []));
  if (!MX.user.team) return;
  const l = document.createElement('label'), f = document.createElement('input'); l.className = 'up'; l.textContent = 'Upload your own'; f.type = 'file'; f.id = 'file'; f.accept = 'image/png,image/jpeg,image/webp'; l.append(f); row.append(l);
  // cut to a square and made small here, so only a tiny picture is sent
  f.onchange = async () => {
    try {
      const m = await createImageBitmap(f.files[0]), n = Math.min(m.width, m.height), c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = 192;
      x.fillStyle = '#fffdf5'; x.fillRect(0, 0, 192, 192); x.imageSmoothingQuality = 'high'; x.drawImage(m, (m.width - n) / 2, (m.height - n) / 2, n, n, 0, 0, 192, 192);
      await pick(c.toDataURL('image/jpeg', .85));
    } catch { $('oops').textContent = 'That file could not be opened. Use a PNG, JPG or WebP picture.'; f.value = ''; }
  };
}
async function me() { const k = await MX.token(), r = k ? await MX.req('/auth/v1/user', null, { token: k, method: 'GET' }) : null; return r?.ok ? r.d : {}; }
const NOW = field('p0', 'Current password', 'password', 'autocomplete="current-password" maxlength="72"');
// checks the password by logging in with it. The new login takes the place of the old one. Returns a message when it is wrong
async function prove() {
  const p = $('p0').value; if (!p) return 'Enter your current password.';
  const u = await me(); if (!u.email) return MX.user ? MX.why({ code: 'offline' }) : 'You have been logged out. Please log in again.';
  const r = await MX.auth('/auth/v1/token?grant_type=password', { email: u.email, password: p });
  if (!r.ok) return r.code === 'invalid_credentials' ? 'That is not your current password.' : MX.why(r);
  const old = await MX.token(); if (!await MX.enter(r.d, MX.user.until)) return MX.why({});
  if (old) MX.req('/auth/v1/logout?scope=local', {}, { token: old });
  session = r.d; session.email = u.email;
}
function password() {
  screen('Change Password', 'Your other devices, and the game, will ask you to log in again.', NOW + NEW.replace('>Password<', '>New password<').replace('>Confirm password<', '>Confirm new password<'), 'Save password', async () => {
    const e = badPass([MX.user.name.toLowerCase()]) || await prove(); if (e) return e;
    const r = await MX.req('/auth/v1/user', { password: $('p1').value }, { token: session.access_token, method: 'PUT' });
    if (!r.ok) return MX.why(r);
    await MX.req('/auth/v1/logout?scope=others', {}, { token: session.access_token }); profile('Your password is changed.');
  }, [['Back', () => profile()]]);
}
function email() {
  screen('Change Email', '', EMAIL.replace('>Email<', '>New email<') + NOW, 'Continue', async () => {
    const m = mail(); if (!m) return 'Enter your full new email address.';
    const e = await prove(); if (e) return e;
    if (m === session.email) return 'That is already your email.';
    const r = await MX.req('/auth/v1/user', { email: m }, { token: session.access_token, method: 'PUT' });
    if (!r.ok) return r.status === 500 ? 'The code could not be sent. Please try again in a moment.' : MX.why(r);
    moved(m, m, session.email);
  }, [['Back', () => profile()]]);
}
// adds an email and a password to an account made with Google, Discord or GitHub. It stays the same account. Nothing changes before the code from that email is entered
function addLogin() {
  screen('Add Email and Password', 'Then you can also log in with these. Your account stays the same, and your other log-in keeps working. We send a 6-digit code to the email first.', EMAIL + NEW, 'Send code', async () => {
    const m = mail(); if (!m) return 'Enter your full email address.';
    const e = badPass([MX.user.name.toLowerCase(), m, m.split('@')[0]]); if (e) return e;
    const u = await me(), k = await MX.token(); if (!u.email || !k) return MX.user ? MX.why({ code: 'offline' }) : 'You have been logged out. Please log in again.';
    const same = m === u.email, add = { p: $('p1').value, same }, r = same ? await MX.auth('/auth/v1/otp', { email: m, create_user: false }) : await MX.req('/auth/v1/user', { email: m }, { token: k, method: 'PUT' });
    if (!r.ok) return MX.why(r);
    moved(m, m, u.email, add);
  }, [['Back', () => profile()]]);
  me().then(u => { if ($('em') && !$('em').value) $('em').value = u.email || ''; });
}
// the code from the new address, then the one from the old address if the server asks for both. add = the password that comes with it (addLogin)
function moved(m, at, old, add) {
  let tries = 0;
  screen('Check Your Email', `We sent a 6-digit code to ${at}. Look in your spam folder too. ${add ? 'Nothing changes' : 'Your email stays the same'} until you enter it.`, field('cd', '6-digit code', 'text', 'inputmode="numeric" autocomplete="one-time-code" maxlength="6"'), 'Verify', async () => {
    if (add?.at) return added(m, add);
    const c = $('cd').value.replace(/\D/g, ''); if (c.length !== 6) return 'The code has 6 numbers.';
    if (tries >= 5) return 'Too many wrong codes. Press Cancel and start again.';
    const r = await MX.req('/auth/v1/verify', { type: add?.same ? 'email' : 'email_change', email: at, token: c });
    if (!r.ok) { if (r.status) tries++; return MX.why(r); }
    if (!r.d?.access_token) return at === old ? MX.why({}) : void moved(m, old, old, add);
    if (!await MX.enter(r.d, MX.user?.until)) return MX.why({});
    if (add) { add.at = r.d.access_token; return added(m, add); }
    profile(`Your email is now ${m}. Use it to log in here and in the game.`);
  }, [['Cancel', () => profile()]]);
}
// the email is proven: now the password
async function added(m, add) {
  const r = await MX.req('/auth/v1/user', { password: add.p }, { token: add.at, method: 'PUT' }); if (!r.ok && r.code !== 'same_password') return MX.why(r);
  profile(`Done. You can now also log in with ${m} and your password, here and in the game.`);
}
addEventListener('mx-account', () => { if (!MX.user && location.hash === '#profile') show(); });
// someone's public profile: only their name, picture and flairs
const SEEN = new URLSearchParams(location.search).get('player');
async function player() {
  let to = box; const part = c => { to = document.createElement('div'); to.className = c; box.append(to); }; box.innerHTML = '<h1></h1><p class="tx" role="status">One moment...</p>'; const h1 = box.querySelector('h1'), p = box.querySelector('p'); h1.textContent = SEEN;
  const k = MX.user ? await MX.token() : null, r = await MX.rpc('mx_page', { p_name: SEEN }, k || undefined);
  if (!r.ok || !r.d) { p.textContent = r.ok ? 'There is no player with this name.' : MX.why(r); return; }
  const f = MX.face(r.d.pic, r.d.name); f.classList.add('big'); lay('two'); part('l1'); to.append(f, h1, p); { const s = document.createElement('span'); s.textContent = r.d.name; h1.replaceChildren(MX.paint(s, r.d.name)); } document.title = r.d.name + ' - Mystix.games';
  MX.tags(r.d.flair).forEach(t => h1.append(' ', t)); p.textContent = r.d.line || ''; p.style.fontWeight = 700; p.hidden = !r.d.line;
  const d = r.d, add = (tag, text, cls) => { const x = document.createElement(tag); if (text) x.textContent = text; if (cls) x.className = cls; to.append(x); return x; };
  if (d.about) add('p', d.about, 'about');
  add('div', '', 'orbs').append(...d.ench.filter(e => ENCH[e]).map(e => orb(e)));
  part('l2'); add('h2', 'Recent activity'); const acts = d.reviews.map(x => ({ ...x, head: `Reviewed Witches and Wizards: ${x.stars} out of 5 stars` })).sort((a, b) => new Date(b.at) - new Date(a.at));
  if (acts.length) add('ul', '', 'acts').append(...acts.map(x => { const li = document.createElement('li'), b = document.createElement('b'), s = document.createElement('small'), t = document.createElement('p'); b.textContent = x.head; s.textContent = new Date(x.at).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }); t.textContent = x.body; li.append(b, ' ', s, t); return li; }));
  else add('p', 'Nothing recent.');
  add('h2', 'Stats'); const st = d.stats.filter(([k]) => STAT[k]); if (!st.length) add('p', 'No stats yet.');
  for (const g of new Set(st.map(([k]) => STAT[k][0]))) {
    const m = add('details'), s = document.createElement('summary'), l = document.createElement('dl'); s.textContent = g; m.append(s, l);
    for (const [k, v] of st) if (STAT[k][0] === g) { const a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = STAT[k][1]; b.textContent = amount(k, v); l.append(a, b); }
  }
  part('r'); add('h2', 'Achievements'); const known = L => (L || []).filter(([id]) => Object.hasOwn(ACH, id)), won = known(d.ach), all = known(d.all); if (!won.length && !all.length) { lay(''); return void add('p', 'None to show yet.'); }
  const ul = add('ul', '', 'acts'); ul.append(...won.map(x => medal(...x))); if (all.length <= won.length) return;
  const b = add('button', `View all (${all.length})`, 'go'); b.type = 'button'; b.onclick = () => { ul.replaceChildren(...all.map(x => medal(...x))); b.remove(); };
}
const show = () => SEEN ? player() : MX.user ? location.hash === '#born' ? born() : profile() : wait ? code() : location.hash === '#register' ? register() : login();
const go = h => location.hash === '#' + h ? show() : location.hash = h;
addEventListener('hashchange', show); { const q = new URLSearchParams(location.search), h = new URLSearchParams(location.hash.slice(1)), b = q.has('code') || q.has('error') ? q : h.has('error') ? h : null; b ? MX.user ? linked(b) : comeBack(b) : show(); }
