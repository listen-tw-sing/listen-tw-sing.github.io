// Card carousel and its songs on the 贊助頁 and 小費箱.
// Every 4.2 s the next card comes to the front; a swipe, a tap on a side card, the ‹ › buttons or the arrow keys
// move it by hand, and it rests while the pointer is over it, while it has focus, and while the tab is hidden.
// Every card has its own song (data-song). The music button plays the front card's song; when it ends the next
// card comes to the front and its song starts, and bringing a card to the front by hand switches to its song.
// One <audio> element plays them all, its src swapped, so iOS lets the next song start without another tap.
// While a song plays, its card's photo becomes a slideshow: the cover, then the card's slides (.card__slide), each
// shown for an equal share of the song, cross-faded, and always panning or zooming. A #key in the address opens
// the page on that card (for a link from one short video).
// A card without data-song (the premiere card before Season 2 starts) is passed over by the music: the button starts
// the next card's song, and bringing that card to the front leaves the song that is playing alone.
// With reduced motion asked for, nothing moves by itself.
(function () {
  var stage = document.querySelector('.stage');
  if (!stage) return;
  var cards = Array.prototype.slice.call(stage.querySelectorAll('.card'));
  var n = cards.length;
  var HOLD = 4200;
  var still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var audio = stage.querySelector('.music audio');
  var btn = stage.querySelector('.music__btn');
  var label = stage.querySelector('.music__label');
  var i = 0, timer = 0, resting = false, singing = -1, want = false, tries = 0, swapping = false;

  cards.forEach(function (c, k) { if (c.classList.contains('is-front')) i = k; });
  var hash = decodeURIComponent(location.hash.slice(1));
  cards.forEach(function (c, k) { if (hash && c.getAttribute('data-key') === hash) i = k; });

  // covers load when their card comes within two places of the front; slides when the card's song starts
  function load(im) {
    if (im.getAttribute('src') || !im.getAttribute('data-src')) return;
    if (im.getAttribute('data-srcset')) im.setAttribute('srcset', im.getAttribute('data-srcset'));
    im.setAttribute('src', im.getAttribute('data-src'));
  }

  function place() {
    cards.forEach(function (c, k) {
      var o = ((k - i) % n + n) % n;
      if (o > n / 2) o -= n;
      var a = Math.abs(o);
      c.style.setProperty('--o', o);
      c.style.setProperty('--a', a);
      c.classList.toggle('is-front', o === 0);
      c.classList.toggle('is-far', a >= 3);
      c.setAttribute('aria-hidden', o === 0 ? 'false' : 'true');
      if (a <= 2) load(c.querySelector('.card__cover'));
    });
    stage.style.setProperty('--glow', cards[i].style.getPropertyValue('--f'));
  }

  function playing() { return want; }        // music is on: also between songs, while the next one loads

  function hasSong(k) { return cards[k].hasAttribute('data-song'); }
  function songFrom(k) {                     // card k if it has a song, else the first one after it that has
    for (var s = 0; s < n; s++) if (hasSong((k + s) % n)) return (k + s) % n;
    return k % n;
  }

  function go(k) {
    i = ((k % n) + n) % n;
    place();
    if (want && singing !== i && hasSong(i)) sing(i);     // the music follows the front card
    schedule();
  }

  function mark(k) {
    singing = k;
    cards.forEach(function (c, j) { c.classList.toggle('is-singing', j === k); });
  }

  function sing(k) {
    mark(k);
    var t = ++tries;
    swapping = true;
    audio.src = cards[k].getAttribute('data-song');
    startShow(k);
    var p = audio.play();
    // AbortError = a newer song replaced this one before it started; anything else (autoplay refused, file missing) stops
    if (p && p.catch) p.catch(function (e) { if (t === tries && !(e && e.name === 'AbortError')) stop(); });
    var after = cards[songFrom(k + 1)];
    load(after.querySelector('.card__cover'));
    var next = after.getAttribute('data-song');   // fetch the next song while this one plays
    if (!document.querySelector('link[href="' + next + '"]')) {
      var l = document.createElement('link'); l.rel = 'prefetch'; l.as = 'audio'; l.href = next; document.head.appendChild(l);
    }
  }

  // the slideshow
  var FADE = 1200;
  var MOVES = [                                   // zoom in, pan left, zoom out, pan right — in turn
    [{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }],
    [{ transform: 'scale(1.1) translateX(3.5%)' }, { transform: 'scale(1.1) translateX(-3.5%)' }],
    [{ transform: 'scale(1.12)' }, { transform: 'scale(1)' }],
    [{ transform: 'scale(1.1) translateX(-3.5%)' }, { transform: 'scale(1.1) translateX(3.5%)' }]
  ];
  var show = null;                                // { card, imgs, at }

  function share() { return (isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 30) * 1000 / show.imgs.length; }

  function startShow(k) {
    endShow();
    var c = cards[k];
    var imgs = [c.querySelector('.card__cover')].concat(Array.prototype.slice.call(c.querySelectorAll('.card__slide')));
    imgs.forEach(load);
    c.classList.add('is-showing');
    show = { card: c, imgs: imgs, at: -1, title: c.querySelector('.card__who').textContent };
    step(0);
  }

  function step(s) {
    var im = show.imgs[s];
    if (s > 0 && !(im.complete && im.naturalWidth)) return;      // not loaded yet: the current photo stays a little longer
    var prev = show.at > 0 ? show.imgs[show.at] : null;
    show.at = s;
    retitle(show.card, s > 0 ? im.getAttribute('data-title') : show.title);
    if (!still.matches && im.animate) {
      if (im._move) im._move.cancel();
      im._move = im.animate(MOVES[s % MOVES.length], { duration: share() + FADE, easing: 'ease-in-out', fill: 'both' });
    }
    if (s > 0) im.classList.add('is-on');                         // later slides sit above earlier ones: fade in on top
    if (prev) setTimeout(function () { prev.classList.remove('is-on'); }, FADE);
  }

  // the card's title follows the photo: it fades out, changes, and fades back in during the photo's cross-fade
  function retitle(c, text) {
    var who = c.querySelector('.card__who');
    if (who._fade) { who._fade.onfinish = null; who._fade.cancel(); who._fade = null; }   // a newer title wins
    if (!text || who.textContent === text) return;
    if (!who.animate) { who.textContent = text; return; }
    who._fade = who.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE / 2, easing: 'ease-in' });
    who._fade.onfinish = function () {
      who.textContent = text;
      who._fade = who.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE / 2, easing: 'ease-out' });
    };
  }

  function endShow() {
    if (!show) return;
    retitle(show.card, show.title);
    show.imgs.forEach(function (im) { im.classList.remove('is-on'); if (im._move) { im._move.cancel(); im._move = null; } });
    show.card.classList.remove('is-showing');
    show = null;
  }

  function stop() {
    endShow();
    want = false; audio.pause(); mark(-1);
    btn.setAttribute('aria-pressed', 'false'); label.textContent = '聽歌曲串燒';
    stage.classList.remove('is-playing'); schedule();
  }

  function schedule() {
    clearTimeout(timer);
    if (n > 1 && !resting && !document.hidden && !still.matches && !playing()) timer = setTimeout(function () { go(i + 1); }, HOLD);
  }

  // hand controls
  stage.querySelector('.stage__nav--prev').addEventListener('click', function (e) { e.stopPropagation(); go(i - 1); });
  stage.querySelector('.stage__nav--next').addEventListener('click', function (e) { e.stopPropagation(); go(i + 1); });
  stage.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') { go(i - 1); e.preventDefault(); }
    if (e.key === 'ArrowRight') { go(i + 1); e.preventDefault(); }
  });
  var x0 = null, y0 = 0, swiped = false;
  stage.addEventListener('pointerdown', function (e) { x0 = e.clientX; y0 = e.clientY; swiped = false; });
  stage.addEventListener('pointerup', function (e) {
    if (x0 === null) return;
    var dx = e.clientX - x0, dy = e.clientY - y0;
    x0 = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) { swiped = true; go(dx < 0 ? i + 1 : i - 1); }
  });
  stage.addEventListener('pointercancel', function () { x0 = null; });
  cards.forEach(function (c, k) {
    c.addEventListener('click', function () { if (!swiped && k !== i) go(k); });
  });
  function rest(on) { resting = on; schedule(); }
  stage.addEventListener('mouseenter', function () { rest(true); });
  stage.addEventListener('mouseleave', function () { rest(stage.contains(document.activeElement)); });
  stage.addEventListener('focusin', function () { rest(true); });
  stage.addEventListener('focusout', function (e) { if (!stage.contains(e.relatedTarget)) rest(stage.matches(':hover')); });
  document.addEventListener('visibilitychange', schedule);

  // the songs
  if (audio && btn) {
    audio.volume = 0.75;
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (want) { stop(); return; }
      want = true;
      btn.setAttribute('aria-pressed', 'true'); label.textContent = '暫停音樂';
      stage.classList.add('is-playing'); clearTimeout(timer);
      i = songFrom(i); place();
      sing(i);
    });
    audio.addEventListener('ended', function () { if (want) { singing = -1; go(songFrom(i + 1)); } });
    audio.addEventListener('playing', function () { swapping = false; });
    audio.addEventListener('timeupdate', function () {
      if (!show || show.card !== cards[singing]) return;
      var s = Math.min(show.imgs.length - 1, Math.floor(audio.currentTime * 1000 / share()));
      if (s > show.at) step(s);
    });
    audio.addEventListener('error', function () { if (want) stop(); });
    // paused by the system (lock screen, a call): show it as stopped; the pause at the end of a song is not one
    audio.addEventListener('pause', function () { if (want && !swapping && !audio.ended) stop(); });
  }

  place();
  schedule();
})();
