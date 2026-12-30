// the leaderboard: 100 players at a time
(() => {
  const list = document.getElementById('board'), said = document.getElementById('bs'), more = document.getElementById('more'), seen = new Set(), all = Object.keys(ACH).length; document.getElementById('all').textContent = all; let skip = 0;
  async function load() {
    more.disabled = true; const r = await MX.rpc('mx_leaders', { p_skip: skip }); more.disabled = false;
    if (!r.ok) { said.textContent = MX.why(r); more.hidden = false; return; }
    skip += r.d.list.length;
    for (const p of r.d.list) {
      if (seen.has(p.name)) continue; seen.add(p.name);
      const li = document.createElement('li'), at = document.createElement('span'), who = document.createElement('span'), n = document.createElement('span');
      at.className = 'at'; at.textContent = (p.same ? '=' : '#') + p.place; who.className = 'nm'; who.append(MX.who(p.name), ...MX.tags(p.flair).flatMap(f => [' ', f])); n.className = 'n'; n.textContent = `${p.n}/${all}`; n.title = `${p.n} of ${all} achievements`;
      li.append(at, MX.face(p.pic, p.name), who, n); list.append(li);
    }
    said.textContent = seen.size ? '' : 'Nobody is on the leaderboard yet. Earn an achievement in the game while logged in to be the first.'; more.hidden = !r.d.list.length || skip >= r.d.total;
  }
  more.onclick = load; load();
})();
