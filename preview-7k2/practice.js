// practice copy: every account and answer here is made up. Nothing is read from or sent to the real accounts
(() => {
  const as = new URLSearchParams(location.search).get('as') || 'out', team = as === 'admin', now = Date.now() / 1000 | 0, get = Storage.prototype.getItem;
  Storage.prototype.getItem = function (k) { return k === 'mystix-account' ? (as === 'out' ? null : JSON.stringify({ name: team ? 'PracticeBoss' : 'PracticeAnnabelle', pic: '3', team, at: 'x', rt: 'x', exp: now + 9e4, until: now + 9e4 })) : get.call(this, k); };
  Storage.prototype.setItem = Storage.prototype.removeItem = () => {};
  const P = ['Potter', 'PotionMaster', 'PotatoWizard99'], A = { mx_reviews: { average: 4.5, count: 1, list: [{ name: 'Potter', stars: 5, body: 'A practice review about potions.', at: new Date }] }, mx_inks: {}, mx_leaders: { total: 3, list: P.map((n, i) => ({ place: i + 1, name: n, n: 30 - i, pic: String(i + 1), flair: '' })) },
    mx_friends: { dm: true, age: true, blocked: 0, list: P.map((n, i) => ({ name: n, pic: String(i + 1), flair: '', medals: 0, ach: 3 })), asks: [], sent: [], battles: [] },
    mx_search: { state: 'ok', team, players: P.map((n, i) => ({ name: n, pic: String(i + 1) })), reviews: [{ name: 'Potter', stars: 5, body: 'A practice review about potions that is long enough to need more than one line in the small box, and then a bit more.' }], chat: as === 'out' ? [] : [{ name: 'PotionMaster', body: 'anyone up for a potion battle?', at: new Date }] },
    mx_admin: team ? { found: 1, list: [{ name: 'Potter', email: 'practice@example.com', joined: new Date, seen: new Date, played: 9000, role: '' }], totals: [['Players', 3], ['Reviews', 1]] } : null };
  window.fetch = async u => ({ ok: true, status: 200, text: async () => JSON.stringify(A[u.split('/').pop()] ?? null) });
})();
