// The trailer on the home page. It always starts muted, on every visit, until the visitor turns the sound on.
(() => {
  const v = document.getElementById('film'), box = v.closest('.reel'), $ = id => document.getElementById(id);
  const big = $('big'), snd = $('snd'), stop = $('stop_'), wide = $('wide');
  const play = () => v.play().catch(() => {}), turn = () => v.paused ? play() : v.pause();
  const draw = () => { big.hidden = !v.paused; stop.hidden = v.paused; box.classList.toggle('loud', !v.muted); };
  v.controls = false; v.muted = true; box.querySelector('.ctl').hidden = false;

  snd.onclick = () => { v.muted = !v.muted; if (!v.muted) { if (!v.volume) v.volume = 1; play(); } };
  stop.onclick = () => { v.pause(); big.focus(); }; big.onclick = () => { play(); stop.hidden = false; stop.focus(); }; v.onclick = turn;
  // iPhones can only show the video itself full screen, with their own controls
  if (!box.requestFullscreen && !v.webkitEnterFullscreen) wide.hidden = true;
  wide.onclick = () => document.fullscreenElement ? document.exitFullscreen() : box.requestFullscreen ? box.requestFullscreen().catch(() => {}) : v.webkitEnterFullscreen();
  document.addEventListener('fullscreenchange', () => wide.setAttribute('aria-label', document.fullscreenElement ? 'Leave full screen' : 'Watch full screen'));
  for (const e of ['play', 'pause', 'volumechange']) v.addEventListener(e, draw);

  // no trailer.mp4 on the site, or it can't be played: show the game card alone
  const gone = () => { box.hidden = true; };
  v.addEventListener('error', gone); if (v.error || v.networkState === 3) gone();

  // coming back with the Back button counts as a new visit
  addEventListener('pageshow', e => { if (e.persisted) { v.muted = true; draw(); } });
  // people who asked their device for less movement start it themselves
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) { v.autoplay = false; v.pause(); } else play();
  draw();
})();
