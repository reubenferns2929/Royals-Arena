(() => {

  /* ========== HELPERS ========== */
  const $ = s => document.querySelector(s);

  // Makes text safe before it is placed inside HTML
  const esc = s => String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));

  // Date as YYYY-MM-DD
  const iso = d =>
    d.getFullYear() + '-' +
    String(d.getMonth() + 1).padStart(2, '0') + '-' +
    String(d.getDate()).padStart(2, '0');

  // Price for one hour starting at hour h (0-23). t = total, a = advance
  const rate = h => h < 19
    ? { t: 800, a: 200, k: 'Day' }
    : { t: 1200, a: 500, k: 'Night' };

  // Hour number to label, e.g. 19 -> "7:00 PM"
  const tl = h => (h % 12 || 12) + ':00 ' + (h % 24 < 12 ? 'AM' : 'PM');

  // Rupee formatting
  const inr = n => '₹' + Number(n).toLocaleString('en-IN');

  // Friendly date label
  const dlabel = d => new Date(d + 'T00:00').toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });


  /* ========== BOOKINGS STORAGE (this browser only) ========== */
  let B = [];
  try {
    B = JSON.parse(localStorage.getItem('ra-bookings') || '[]');
  } catch (e) { }

  const save = () => {
    try {
      localStorage.setItem('ra-bookings', JSON.stringify(B));
    } catch (e) { }
  };


  /* ========== AVAILABILITY ========== */

  // Sample "already booked" slots so the calendar shows red slots in the demo
  const seed = (d, h) => {
    let x = 7;
    for (const c of d + '-' + h) x = (x * 31 + c.charCodeAt(0)) % 97;
    return h >= 17 && h <= 22 ? x % 3 === 0 : x % 8 === 0;
  };

  // Is this hour covered by a confirmed booking?
  const held = (d, h) =>
    B.some(b => b.st === 'confirmed' && b.d === d && h >= b.s && h < b.s + b.n);

  // Has this hour already started (today) or is the date in the past?
  const past = (d, h) => {
    const n = new Date();
    const t = iso(n);
    return d < t || (d === t && h <= n.getHours());
  };

  const taken = (d, h) => seed(d, h) || held(d, h);
  const open = (d, h) => !taken(d, h) && !past(d, h);

  // Current selection: date, start hour, number of hours, totals
  const S = { d: iso(new Date()), s: null, n: 1, T: 0, A: 0 };

  // How many hours in a row (max 6) are open starting at hour h
  const maxFor = h => {
    let c = 0;
    while (h + c < 24 && c < 6 && open(S.d, h + c)) c++;
    return c;
  };


  /* ========== SLOT GRID ========== */
  function render() {
    const g = $('#grid');
    g.innerHTML = '';
    let free = 0;

    for (let h = 0; h < 24; h++) {
      const t = taken(S.d, h);
      const p = !t && past(S.d, h);
      const sel = S.s !== null && h >= S.s && h < S.s + S.n;
      const b = document.createElement('button');

      b.type = 'button';
      b.className = 'slot' + (t ? ' b' : p ? ' p' : '') + (sel ? ' s' : '');
      b.disabled = t || p;
      if (!t && !p) free++;

      b.innerHTML =
        '<b>' + tl(h).replace(':00', '') + '</b>' +
        '<small>' + (t ? 'Booked' : p ? 'Passed' : inr(rate(h).t)) + '</small>';

      b.onclick = () => {
        S.s = h;
        S.n = Math.min(S.n, maxFor(h));
        $('#err').textContent = '';
        render();
      };

      g.append(b);
    }

    $('#live').textContent = free + ' of 24 hours open';
    $('#hr').textContent = S.n;
    summary();
  }


  /* ========== PRICE SUMMARY ========== */
  function summary() {
    const L = $('#lines');
    L.innerHTML = '';

    if (S.s === null) {
      $('#when').textContent = 'Pick a start time';
      ['#tt', '#ta', '#tb'].forEach(i => $(i).textContent = '—');
      $('#pay').textContent = 'Pay advance';
      return;
    }

    let T = 0;
    let A = 0;

    // Each hour is priced on its own (so a booking can cross 7 PM)
    for (let i = 0; i < S.n; i++) {
      const r = rate(S.s + i);
      T += r.t;
      A += r.a;
      const li = document.createElement('li');
      li.innerHTML = '<span>' + tl(S.s + i) + ' · ' + r.k + '</span><b>' + inr(r.t) + '</b>';
      L.append(li);
    }

    S.T = T;
    S.A = A;

    $('#when').textContent = dlabel(S.d) + ', ' + tl(S.s) + ' to ' + tl((S.s + S.n) % 24);
    $('#tt').textContent = inr(T);
    $('#ta').textContent = inr(A);
    $('#tb').textContent = inr(T - A);
    $('#pay').textContent = 'Pay ' + inr(A) + ' advance';
  }


  /* ========== MY BOOKINGS LIST ========== */
  function list(hl) {
    const el = $('#mine');
    el.innerHTML = '';

    if (!B.length) {
      el.innerHTML = '<p class="empty">No bookings yet. Pick a slot above and it will appear here.</p>';
      return;
    }

    B.slice().reverse().forEach(b => {
      const r = document.createElement('div');
      r.className = 'br' + (b.st === 'cancelled' ? ' x' : '') + (b.id === hl ? ' hl' : '');

      r.innerHTML =
        '<div><b class="d">' + esc(b.id) + '</b>' +
        '<span>' + esc(dlabel(b.d)) + ', ' + tl(b.s) + ' to ' + tl((b.s + b.n) % 24) +
        ' (' + Number(b.n) + ' h)</span></div>' +
        '<div><span>Advance paid ' + inr(b.a) + '</span>' +
        '<span>Pay at the turf ' + inr(b.t - b.a) + '</span></div>' +
        '<div class="act"><em>' + (b.st === 'confirmed' ? 'Confirmed' : 'Cancelled') + '</em></div>';

      if (b.st === 'confirmed') {
        const c = document.createElement('button');
        c.type = 'button';
        c.className = 'lnk';
        c.textContent = 'Cancel booking';

        // First tap asks to confirm, second tap cancels and frees the slot
        c.onclick = () => {
          if (c.dataset.s) {
            b.st = 'cancelled';
            save();
            render();
            list();
          } else {
            c.dataset.s = 1;
            c.textContent = 'Tap again to confirm';
          }
        };

        r.querySelector('.act').append(c);
      }

      el.append(r);
    });
  }


  /* ========== CONTROLS: DATE, HOURS, PAY ========== */
  $('#dt').min = S.d;
  $('#dt').value = S.d;

  $('#dt').onchange = e => {
    if (e.target.value) {
      S.d = e.target.value;
      S.s = null;
      $('#err').textContent = '';
      render();
    }
  };

  $('#hm').onclick = () => {
    if (S.n > 1) {
      S.n--;
      $('#err').textContent = '';
      render();
    }
  };

  $('#hp').onclick = () => {
    if (S.n >= 6) return;
    if (S.s !== null && maxFor(S.s) <= S.n) {
      $('#err').textContent = 'The next hour is not open. Pick an earlier start or another date.';
      return;
    }
    S.n++;
    $('#err').textContent = '';
    render();
  };

  // "Pay advance" button: check the form, then open the demo payment window
  $('#pay').onclick = () => {
    const err = $('#err');
    const n = $('#nm').value.trim();
    const ph = $('#ph').value.replace(/\D/g, '').slice(-10);

    if (S.s === null) return err.textContent = 'Pick a start time first.';
    if (n.length < 2) return err.textContent = 'Enter your name.';
    if (!/^[6-9]\d{9}$/.test(ph)) return err.textContent = 'Enter a valid 10-digit mobile number.';

    err.textContent = '';
    S.nm = n;
    S.ph = ph;
    $('#pa').textContent = Number(S.A).toLocaleString('en-IN');
    sfx.init();
    $('#pm').hidden = false;
    $('#ok').focus();
  };

  $('#cl').onclick = () => { $('#pm').hidden = true; };

  // Demo of a failed payment: nothing is booked, slot stays open
  $('#no').onclick = () => {
    $('#pm').hidden = true;
    $('#err').textContent = 'Payment failed. Nothing was charged and your slot is still open. Try again.';
  };

  // Demo of a successful payment: save the booking and play the goal animation
  $('#ok').onclick = () => {
    $('#pm').hidden = true;

    // Last check so the same hour cannot be booked twice
    if (maxFor(S.s) < S.n) {
      $('#err').textContent = 'One of these hours was just taken. Pick another slot.';
      render();
      return;
    }

    const b = {
      id: 'RA-' + Math.random().toString(36).slice(2, 8).toUpperCase(),
      nm: S.nm,
      d: S.d,
      s: S.s,
      n: S.n,
      t: S.T,
      a: S.A,
      st: 'confirmed'
    };

    B.push(b);
    save();
    S.s = null;
    S.n = 1;
    render();
    list();
    celebrate(b);
  };


  /* ========== SOUND (made in the browser, no audio files) ========== */
  const sfx = {
    a: null,
    m: null,
    mu: false,

    init() {
      try {
        if (!this.a) {
          this.a = new (window.AudioContext || window.webkitAudioContext)();
          this.m = this.a.createGain();
          this.m.connect(this.a.destination);
        }
        this.a.resume();
      } catch (e) { }
    },

    // Crowd noise: filtered white noise that swells and fades
    noise(d, f, g) {
      const a = this.a;
      if (!a) return;

      const n = a.sampleRate * d;
      const b = a.createBuffer(1, n, a.sampleRate);
      const c = b.getChannelData(0);
      for (let i = 0; i < n; i++) c[i] = Math.random() * 2 - 1;

      const s = a.createBufferSource();
      const fl = a.createBiquadFilter();
      const gn = a.createGain();
      const t = a.currentTime;

      s.buffer = b;
      fl.type = 'bandpass';
      fl.frequency.value = f;
      gn.gain.setValueAtTime(0, t);
      gn.gain.linearRampToValueAtTime(g, t + d * .3);
      gn.gain.linearRampToValueAtTime(0, t + d);

      s.connect(fl);
      fl.connect(gn);
      gn.connect(this.m);
      s.start();
    },

    // Ball kick sound
    thump() {
      const a = this.a;
      if (!a) return;

      const o = a.createOscillator();
      const g = a.createGain();
      const t = a.currentTime;

      o.frequency.setValueAtTime(170, t);
      o.frequency.exponentialRampToValueAtTime(40, t + .2);
      g.gain.setValueAtTime(.9, t);
      g.gain.exponentialRampToValueAtTime(.001, t + .25);

      o.connect(g);
      g.connect(this.m);
      o.start();
      o.stop(t + .3);
    },

    mute() {
      this.mu = !this.mu;
      if (this.m) this.m.gain.value = this.mu ? 0 : 1;
      return this.mu;
    }
  };

  $('#mute').onclick = () => {
    $('#mute').textContent = sfx.mute() ? '🔇' : '🔊';
  };


  /* ========== GOAL CELEBRATION ========== */
  const G = $('#goal');
  let tm = [];          // pending timers
  let raf = 0;          // current animation frame
  let cfOn = false;     // confetti running?

  const at = (f, t) => tm.push(setTimeout(f, t));

  // Put the ball on its curved path. p goes from 0 (kick) to 1 (in the net)
  function place(p) {
    const x = (1 - p) * (1 - p) * 130 + 2 * (1 - p) * p * 330 + p * p * 420;
    const y = (1 - p) * (1 - p) * 420 + 2 * (1 - p) * p * 60 + p * p * 215;
    $('#bl').setAttribute(
      'transform',
      'translate(' + x + ' ' + y + ') rotate(' + (p * 900) + ') scale(' + (.85 - .5 * p) + ')'
    );
  }

  // Slow-motion flight: fast at the start, slowing as it nears the goal
  function fly() {
    const D = 2800;
    const t0 = performance.now();

    const step = now => {
      const u = Math.min((now - t0) / D, 1);
      place(1 - Math.pow(1 - u, 1.6));
      if (u < 1) raf = requestAnimationFrame(step);
      else scored();
    };

    raf = requestAnimationFrame(step);
  }

  function confetti() {
    const c = $('#cf');
    const x = c.getContext('2d');
    c.width = innerWidth;
    c.height = innerHeight;

    const cols = ['#3dff8a', '#ffffff', '#ffd24d', '#7dffb5', '#1fd16b'];

    const P = Array.from({ length: 200 }, () => {
      const a = Math.random() * 6.283;
      const v = 4 + Math.random() * 13;
      return {
        x: c.width / 2,
        y: c.height * .42,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 6,
        w: 6 + Math.random() * 7,
        h: 3 + Math.random() * 5,
        r: Math.random() * 6,
        vr: (Math.random() - .5) * .4,
        c: cols[Math.random() * 5 | 0]
      };
    });

    cfOn = true;

    (function frame() {
      if (!cfOn) return;
      x.clearRect(0, 0, c.width, c.height);
      let live = 0;

      P.forEach(p => {
        p.vy += .28;
        p.vx *= .992;
        p.x += p.vx;
        p.y += p.vy;
        p.r += p.vr;

        if (p.y < c.height + 20) {
          live++;
          x.save();
          x.translate(p.x, p.y);
          x.rotate(p.r);
          x.fillStyle = p.c;
          x.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
          x.restore();
        }
      });

      if (live) requestAnimationFrame(frame);
      else cfOn = false;
    })();
  }

  // Show GOOOOOAL, then BOOKING CONFIRMED + details, then the button
  function reveal(now) {
    const d = now ? 0 : 1;
    at(() => G.classList.add('t1'), 0);
    at(() => G.classList.add('t2'), d * 1700);
    at(() => G.classList.add('t3'), d * 2500);
  }

  // The ball is in the net
  function scored() {
    $('#net').classList.add('hit');

    // Floodlights flash
    [0, 1, 2, 3, 4, 5].forEach(i =>
      at(() => G.classList.toggle('on', i % 2 === 1), i * 110)
    );

    // White flash
    const f = $('#flash');
    f.classList.add('on');
    at(() => f.classList.remove('on'), 90);

    // Crowd roar
    sfx.noise(5, 900, .5);
    sfx.noise(5, 2400, .15);

    confetti();

    // Ball drops inside the net
    const t1 = performance.now();
    (function drop(n) {
      const q = Math.min((n - t1) / 600, 1);
      $('#bl').setAttribute(
        'transform',
        'translate(420 ' + (215 + 48 * q * q) + ') rotate(900) scale(.35)'
      );
      if (q < 1) raf = requestAnimationFrame(drop);
    })(t1);

    reveal();
  }

  function closeGoal(quiet) {
    tm.forEach(clearTimeout);
    tm = [];
    cancelAnimationFrame(raf);
    cfOn = false;

    const c = $('#cf');
    c.getContext('2d').clearRect(0, 0, c.width, c.height);

    const id = G.dataset.id;
    G.hidden = true;
    G.className = '';
    $('#net').classList.remove('hit');
    $('#bl').style.opacity = 0;

    if (!quiet) {
      list(id);
      $('#mineSec').scrollIntoView();
    }
  }

  // Full sequence: dark stadium, lights on, kick, goal, confetti, details
  function celebrate(b) {
    closeGoal(true);

    const set = (i, v) => { $(i).textContent = v; };
    set('#t-i', b.id);
    set('#t-n', b.nm);
    set('#t-d', dlabel(b.d));
    set('#t-t', tl(b.s) + ' to ' + tl((b.s + b.n) % 24));
    set('#t-h', b.n + (b.n > 1 ? ' hours' : ' hour'));
    set('#t-a', inr(b.t));
    set('#t-p', inr(b.a));
    set('#t-r', inr(b.t - b.a));

    G.dataset.id = b.id;
    G.hidden = false;
    G.scrollTop = 0;

    // For people who prefer less motion: skip straight to the result
    if (matchMedia('(prefers-reduced-motion:reduce)').matches) {
      G.classList.add('show', 'on', 'boom');
      reveal(true);
      return;
    }

    at(() => G.classList.add('show'), 30);

    // Floodlights flicker on
    [500, 700, 820, 1020, 1140].forEach((t, i) =>
      at(() => G.classList.toggle('on', i % 2 === 0), t)
    );

    at(() => sfx.noise(3, 700, .18), 600);          // crowd murmur
    at(() => { $('#bl').style.opacity = 1; place(0); }, 1500);  // ball appears
    at(() => { sfx.thump(); fly(); }, 2100);        // kick
  }

  $('#vm').onclick = () => closeGoal();

  // Skip button: jump straight to the result
  $('#sk').onclick = () => {
    tm.forEach(clearTimeout);
    tm = [];
    cancelAnimationFrame(raf);
    cfOn = false;

    const c = $('#cf');
    c.getContext('2d').clearRect(0, 0, c.width, c.height);

    G.classList.add('show', 'on', 't1', 't2', 't3');
    $('#net').classList.add('hit');
    place(1);
    $('#bl').style.opacity = 1;
  };

  // Escape closes the goal screen or the payment window
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (!G.hidden) closeGoal();
      else $('#pm').hidden = true;
    }
  });


  /* ========== HERO: floating dots + floodlights switching on ========== */
  for (let i = 0; i < 26; i++) {
    const s = document.createElement('i');
    const z = 2 + Math.random() * 3;
    s.style.cssText =
      'left:' + Math.random() * 100 + '%;' +
      'width:' + z + 'px;' +
      'height:' + z + 'px;' +
      'animation-duration:' + (8 + Math.random() * 10) + 's;' +
      'animation-delay:-' + Math.random() * 12 + 's';
    $('#dots').append(s);
  }

  const hero = $('.hero');
  [300, 420, 520, 760, 880].forEach((t, i) =>
    setTimeout(() => hero.classList.toggle('on', i % 2 === 0), t)
  );


  /* ========== START ========== */
  render();
  list();

})();