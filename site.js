// Paste the Web3Forms access key here and messages go straight to the inbox.
// While it is empty, the form opens the visitor's own email app instead.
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
  const subject = `[${v.topic}] from ${v.name}`;
  if (!KEY) {
    location.href = `mailto:${MAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(v.message + '\n\n' + v.name + '\n' + v.email)}`;
    return say(`Press send in your email app to finish. If it didn't open, write to ${MAIL}.`);
  }
  button.disabled = true; say('Sending...');
  try {
    const r = await fetch('https://api.web3forms.com/submit', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ access_key: KEY, subject, from_name: 'Mystix website', ...v })
    });
    if (!r.ok || !(await r.json()).success) throw 0;
    form.reset(); say('Sent! Thanks for writing to us.');
  } catch { say(`That didn't send. Please try again, or write to ${MAIL}.`); }
  button.disabled = false;
});
