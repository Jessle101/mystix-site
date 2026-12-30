// The rating box on each game card: the real average, or "No ratings yet"
const STAR = '<svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="#e39a00"><path d="M12 1l3.2 7.3 7.8.8-5.900 5.200 1.700 7.700L12 18l-6.800 4 1.700-7.700L1 9.100l7.800-.8z"/></svg>';
document.querySelectorAll('.rate[data-game]').forEach(async box => {
  const r = await MX.rpc('mx_reviews', { p_game: box.dataset.game });
  if (!r.ok || !r.d?.count) return;
  box.innerHTML = Number(r.d.average) + STAR;
  box.setAttribute('role', 'img'); box.setAttribute('aria-label', `Rated ${r.d.average} out of 5, ${r.d.count} review${r.d.count == 1 ? '' : 's'}`);
});
