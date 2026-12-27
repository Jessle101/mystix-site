// Contact messages are saved in Supabase, in the table "messages" (rules in ../contact.sql).
// Paste a Web3Forms access key here and each one also goes to the inbox.
const KEY = '';
const MAIL = 'support@mystix.games';

// Play: turn a card over
document.querySelectorAll('[data-turn]').forEach(card => card.addEventListener('click', () => {
  const other = card.nextElementSibling || card.previousElementSibling;
  card.hidden = true; other.hidden = false;
  other.classList.add('turn'); other.focus({ preventScroll: true });
}));

// Contact: send a message
const form = document.getElementById('form');
if (form) form.addEventListener('submit', async e => {
  e.preventDefault();
  const note = document.getElementById('note'), button = form.querySelector('.go');
  const say = text => { note.textContent = text; note.hidden = false; };
  const v = Object.fromEntries(new FormData(form));
  if (v.botcheck) return say('Sent! Thanks for writing to us.');   // only robots tick the hidden box
  button.disabled = true; say('Sending...');
  const r = await MX.rpc('mx_contact', { p_topic: v.topic, p_name: v.name, p_email: v.email, p_body: v.message }, await MX.token());
  let sent = r.ok && r.d === 'ok';
  if (KEY && r.d !== 'bad' && r.d !== 'busy') try {
    const w = await fetch('https://api.web3forms.com/submit', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ access_key: KEY, subject: `[${v.topic}] from ${v.name}`, from_name: 'Mystix website', ...v })
    });
    sent = w.ok && (await w.json()).success || sent;
  } catch {}
  if (sent) { form.reset(); say('Sent! Thanks for writing to us.'); }
  else say(r.d === 'bad' ? 'Please check that every box is filled in and your email is right.' : r.d === 'busy' ? `Too many messages right now. Try again later, or write to ${MAIL}.` : `That didn't send. Please try again, or write to ${MAIL}.`);
  button.disabled = false;
});
