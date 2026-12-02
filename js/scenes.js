// Animated scenery drawn on a full-screen canvas.
//   landscape — morning / afternoon / evening, sunny or cloudy
//   rain      — looking out a rainy window (any time of day)
//   night     — night sky with stars, moon and fireflies
// Scene.set({ time, weather }) switches scenes with a cross-fade.

const Scene = (() => {
  const TAU = Math.PI * 2;
  const canvas = document.getElementById('scene');
  const ctx = canvas.getContext('2d');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let W = 0, H = 0, dpr = 1;
  let view = { time: 'morning', weather: 'clear' };
  let fade = null;   // previous frame fading out: { image, start }
  let last = performance.now();
  let clock = 0;     // animation time in seconds

  // ---------- palettes ----------

  const LAND = {
    morning: {
      sky: ['#8FBDEB', '#F6CFC0', '#FFE6BF'], cloudySky: ['#9EABB9', '#C6CBD2', '#DEDCD6'],
      sun: [0.5, 0.44, 44], sunCore: '#FFF4D6', glow: [255, 214, 160],
      hills: ['#B3CFA2', '#88B486', '#5E9470'], tree: '#46785A',
      cloud: 'rgba(255,255,255,0.85)', bird: 'rgba(60,60,80,0.55)',
    },
    afternoon: {
      sky: ['#3A86D6', '#86C0EE', '#D2ECFF'], cloudySky: ['#8796A6', '#B2BDC8', '#D0D7DD'],
      sun: [0.74, 0.2, 38], sunCore: '#FFFDF0', glow: [255, 246, 200],
      hills: ['#93C98A', '#62AA68', '#3E8A52'], tree: '#2F6E40',
      cloud: 'rgba(255,255,255,0.9)', bird: 'rgba(40,50,70,0.55)',
    },
    evening: {
      sky: ['#2C2858', '#B9557C', '#FFAE6A'], cloudySky: ['#45465E', '#77697C', '#A48C8E'],
      sun: [0.68, 0.66, 58], sunCore: '#FFD596', glow: [255, 150, 110],
      hills: ['#7A4E72', '#53395F', '#33263F'], tree: '#251C30',
      cloud: 'rgba(255,196,186,0.5)', bird: 'rgba(40,24,48,0.7)',
    },
  };

  const NIGHT_SKY = ['#060A1C', '#121A44', '#352F68'];
  const NIGHT_CLOUDY_SKY = ['#0B0E16', '#1B2030', '#33384A'];

  const RAIN_OUTSIDE = {
    morning: ['#76879A', '#A9B5C0'],
    afternoon: ['#6A7C8D', '#9DACB9'],
    evening: ['#2A3050', '#5E4F6C'],
    night: ['#0C1120', '#1C2336'],
  };
  const BOKEH_WARM = ['255,190,120', '255,150,110', '255,230,170', '160,200,255'];
  const BOKEH_DAY = ['255,255,255', '220,235,250'];

  // ---------- helpers ----------

  const rand = (a, b) => a + Math.random() * (b - a);
  const rgba = ([r, g, b], a) => `rgba(${r},${g},${b},${a})`;

  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [n >> 16, (n >> 8) & 255, n & 255];
  }

  function mix(a, b, t) {
    const A = hexToRgb(a), B = hexToRgb(b);
    return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`;
  }

  function sky(stops, c = ctx, w = W, h = H) {
    const g = c.createLinearGradient(0, 0, 0, h);
    stops.forEach((col, i) => g.addColorStop(i / (stops.length - 1), col));
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  }

  function ridgeY(x, base, amp, seed) {
    const u = (x / W) * Math.PI;
    const wave = 0.5 * Math.sin(u * 1.3 + seed) + 0.3 * Math.sin(u * 3.1 + seed * 2) + 0.2 * Math.sin(u * 6.7 + seed * 3);
    return H * (base - amp * wave);
  }

  function ridge(base, amp, seed, color) {
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W + 16; x += 16) ctx.lineTo(x, ridgeY(x, base, amp, seed));
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  function glow(x, y, r, color, alpha) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(color, alpha));
    g.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  function cloud(x, y, s, color) {
    const puffs = [[0, 0, 28], [26, -12, 26], [54, -2, 24], [24, 8, 26], [-24, 6, 18], [78, 8, 16]];
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const [dx, dy, r] of puffs) {
      ctx.moveTo(x + dx * s + r * s, y + dy * s);
      ctx.arc(x + dx * s, y + dy * s, r * s, 0, TAU);
    }
    ctx.fill();
  }

  function moveClouds(dt, speed) {
    const s = scale();
    for (const c of clouds) {
      c.x += c.v * dt * speed;
      if (c.x - 60 * c.s * s > W) c.x = -120 * c.s * s;
    }
  }

  const scale = () => Math.min(1.4, Math.max(0.6, W / 1400));
  const TREE_X = [0.05, 0.09, 0.13, 0.54, 0.6, 0.82, 0.87, 0.93];

  // ---------- particles (rebuilt on resize) ----------

  let clouds, stars, birds, fireflies, drops, runners, streaks, bokeh, buildings;
  let shooting = null, nextShoot = 3;
  let outside = null, outsideKey = '';

  function newRunner(fromTop) {
    const y = fromTop ? rand(-H * 0.3, 0) : rand(0, H);
    return { x: rand(0, W), y, lastY: y, r: rand(2.4, 4.6), v: rand(20, 60), trail: [] };
  }

  function build() {
    clouds = Array.from({ length: 9 }, () => ({ x: rand(-100, W), y: rand(0.06, 0.42) * H, s: rand(0.7, 1.5), v: rand(5, 14) }));
    stars = Array.from({ length: Math.round((W * H) / 4500) }, () => ({ x: rand(0, W), y: rand(0, 0.8) * H, r: rand(0.4, 1.6), p: rand(0, TAU), v: rand(0.6, 2.2) }));
    birds = Array.from({ length: 4 }, () => ({ x: rand(-0.2, 0.8) * W, y: rand(0.18, 0.36) * H, s: rand(0.7, 1.1), v: rand(18, 30), p: rand(0, TAU) }));
    fireflies = Array.from({ length: 16 }, () => ({ x: rand(0, W), y: rand(0.8, 0.97) * H, p: rand(0, TAU), v: rand(0.3, 0.8) }));
    drops = Array.from({ length: Math.round((W * H) / 6000) }, () => ({ x: rand(0, W), y: rand(0, H), r: rand(1, 3.2) }));
    runners = Array.from({ length: 18 }, () => newRunner(false));
    streaks = Array.from({ length: 140 }, () => ({ x: rand(0, W), y: rand(0, H), l: rand(10, 26), v: rand(500, 900) }));
    bokeh = Array.from({ length: 22 }, (_, i) => ({ x: rand(0, W), y: rand(0.2, 0.85) * H, r: rand(14, 46), c: i, p: rand(0, TAU) }));

    buildings = [];
    for (let x = -20; x < W; ) {
      const w = rand(50, 130), h = rand(0.18, 0.5) * H;
      const wins = [];
      for (let wy = 14; wy < h - 10; wy += 22) {
        for (let wx = 10; wx < w - 12; wx += 18) wins.push({ x: wx, y: wy, lit: Math.random() < 0.35 });
      }
      buildings.push({ x, w, h, wins });
      x += w + rand(4, 20);
    }
    outsideKey = '';
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    build();
  }

  // ---------- landscape ----------

  function drawLandscape(dt) {
    const p = LAND[view.time];
    const cloudy = view.weather === 'cloudy';
    const s = scale();

    sky(cloudy ? p.cloudySky : p.sky);

    const [sx, sy, sr] = p.sun;
    if (cloudy) {
      glow(sx * W, sy * H, sr * s * 6, p.glow, 0.18);
    } else {
      const pulse = 1 + 0.05 * Math.sin(clock * 1.2);
      glow(sx * W, sy * H, sr * s * 5 * pulse, p.glow, 0.5);
      ctx.fillStyle = p.sunCore;
      ctx.beginPath();
      ctx.arc(sx * W, sy * H, sr * s, 0, TAU);
      ctx.fill();
    }

    moveClouds(dt, cloudy ? 1.4 : 1);
    if (cloudy) {
      const shade = view.time === 'evening' ? 'rgba(70,58,80,0.6)' : 'rgba(140,150,165,0.55)';
      const top = view.time === 'evening' ? 'rgba(150,130,145,0.85)' : 'rgba(232,236,240,0.92)';
      for (const c of clouds) {
        cloud(c.x, c.y + 10 * s, c.s * s * 1.3, shade);
        cloud(c.x, c.y, c.s * s * 1.3, top);
      }
    } else {
      for (const c of clouds.slice(0, 4)) cloud(c.x, c.y, c.s * s, p.cloud);
    }

    if (!cloudy) {
      ctx.strokeStyle = p.bird;
      ctx.lineWidth = 1.6;
      for (const b of birds) {
        b.x += b.v * dt;
        if (b.x > W + 30) { b.x = -30; b.y = rand(0.18, 0.36) * H; }
        const w = 9 * b.s, flap = Math.sin(clock * 6 + b.p) * 4 * b.s;
        const y = b.y + Math.sin(clock * 0.8 + b.p) * 6;
        ctx.beginPath();
        ctx.moveTo(b.x - w, y - flap);
        ctx.quadraticCurveTo(b.x - w / 2, y - flap / 2 - 2, b.x, y);
        ctx.quadraticCurveTo(b.x + w / 2, y - flap / 2 - 2, b.x + w, y - flap);
        ctx.stroke();
      }
    }

    const hills = cloudy ? p.hills.map(h => mix(h, '#808A88', 0.4)) : p.hills;
    ridge(0.66, 0.06, 0.4, hills[0]);
    ridge(0.77, 0.05, 2.2, hills[1]);
    ridge(0.88, 0.04, 4.0, hills[2]);

    const treeColor = cloudy ? mix(p.tree, '#606A68', 0.4) : p.tree;
    ctx.fillStyle = treeColor;
    TREE_X.forEach((fx, i) => {
      const x = fx * W, y = ridgeY(x, 0.88, 0.04, 4.0) + 2;
      const h = H * (0.05 + 0.015 * (i % 3));
      ctx.fillRect(x - h * 0.06, y - h * 0.5, h * 0.12, h * 0.5);
      ctx.beginPath();
      ctx.arc(x, y - h * 0.72, h * 0.34, 0, TAU);
      ctx.fill();
    });
  }

  // ---------- night sky ----------

  function drawNight(dt) {
    const cloudy = view.weather === 'cloudy';
    const s = scale();
    sky(cloudy ? NIGHT_CLOUDY_SKY : NIGHT_SKY);

    for (const st of stars) {
      const a = (0.55 + 0.45 * Math.sin(clock * st.v + st.p)) * (cloudy ? 0.3 : 1);
      ctx.fillStyle = `rgba(255,252,235,${a})`;
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r, 0, TAU);
      ctx.fill();
    }

    const mx = W * 0.78, my = H * 0.2, mr = Math.max(22, Math.min(40, H * 0.045));
    glow(mx, my, mr * 5, [210, 220, 255], cloudy ? 0.12 : 0.28);
    ctx.fillStyle = cloudy ? '#C9C8C0' : '#F3F1E6';
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(190,190,178,0.35)';
    for (const [dx, dy, r] of [[-0.3, -0.2, 0.22], [0.25, 0.15, 0.16], [-0.05, 0.4, 0.12]]) {
      ctx.beginPath();
      ctx.arc(mx + dx * mr, my + dy * mr, r * mr, 0, TAU);
      ctx.fill();
    }

    if (!cloudy) {
      nextShoot -= dt;
      if (!shooting && nextShoot <= 0) {
        shooting = { x: rand(0.1, 0.6) * W, y: rand(0.05, 0.3) * H, life: 0, dur: 0.9 };
        nextShoot = rand(5, 11);
      }
      if (shooting) {
        shooting.life += dt;
        const t = shooting.life / shooting.dur;
        const len = 260 * s;
        const hx = shooting.x + t * len, hy = shooting.y + t * len * 0.45;
        const g = ctx.createLinearGradient(hx, hy, hx - 90 * s, hy - 40 * s);
        g.addColorStop(0, `rgba(255,255,255,${1 - t})`);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.strokeStyle = g;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(hx, hy);
        ctx.lineTo(hx - 90 * s, hy - 40 * s);
        ctx.stroke();
        if (t >= 1) shooting = null;
      }
    } else {
      moveClouds(dt, 1.2);
      for (const c of clouds) cloud(c.x, c.y, c.s * s * 1.4, 'rgba(38,44,62,0.78)');
    }

    ridge(0.72, 0.1, 1.1, cloudy ? '#1A1E2C' : '#1B2150');
    ridge(0.82, 0.07, 3.3, cloudy ? '#11141E' : '#0E1233');
    ridge(0.92, 0.03, 5.2, cloudy ? '#080A10' : '#070A20');

    ctx.fillStyle = cloudy ? '#080A10' : '#070A20';
    TREE_X.forEach((fx, i) => {
      const x = fx * W, y = ridgeY(x, 0.92, 0.03, 5.2) + 4;
      const h = H * (0.07 + 0.02 * (i % 3));
      ctx.beginPath();
      ctx.moveTo(x, y - h);
      ctx.lineTo(x + h * 0.28, y);
      ctx.lineTo(x - h * 0.28, y);
      ctx.closePath();
      ctx.fill();
    });

    for (const f of fireflies) {
      f.x += Math.sin(clock * f.v + f.p) * 14 * dt;
      f.y += Math.cos(clock * f.v * 1.3 + f.p) * 8 * dt;
      const a = 0.5 + 0.5 * Math.sin(clock * 2 * f.v + f.p);
      glow(f.x, f.y, 10, [220, 255, 150], 0.5 * a);
      ctx.fillStyle = `rgba(240,255,190,${a})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y, 1.4, 0, TAU);
      ctx.fill();
    }
  }

  // ---------- rainy window ----------

  // The view outside is drawn small and scaled up, which blurs it like out-of-focus glass.
  function renderOutside(time) {
    const k = 0.25;
    const dark = time === 'evening' || time === 'night';
    const [top, bottom] = RAIN_OUTSIDE[time];
    outside = document.createElement('canvas');
    outside.width = Math.max(1, Math.round(W * k));
    outside.height = Math.max(1, Math.round(H * k));
    const o = outside.getContext('2d');
    o.scale(k, k);
    sky([top, bottom], o);

    const base = H * 0.8;
    const bColor = mix(bottom, '#000000', dark ? 0.45 : 0.3);
    for (const b of buildings) {
      o.fillStyle = bColor;
      o.fillRect(b.x, base - b.h, b.w, b.h);
      for (const w of b.wins) {
        if (!w.lit) continue;
        o.fillStyle = dark ? 'rgba(255,205,140,0.8)' : 'rgba(225,235,245,0.3)';
        o.fillRect(b.x + w.x, base - b.h + w.y, 8, 10);
      }
    }
    o.fillStyle = bColor;
    o.fillRect(0, base, W, H - base);
    outsideKey = time;
  }

  function glassDrop(x, y, r, stretch = 1) {
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * stretch, 0, 0, TAU);
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x - r * 0.3, y - r * 0.35, r * 0.35, 0, TAU);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fill();
  }

  function drawRain(dt) {
    const time = view.time;
    const dark = time === 'evening' || time === 'night';
    if (outsideKey !== time) renderOutside(time);
    ctx.drawImage(outside, 0, 0, W, H);

    const colors = dark ? BOKEH_WARM : BOKEH_DAY;
    for (const b of bokeh) {
      b.x += Math.sin(clock * 0.2 + b.p) * 3 * dt;
      const a = (dark ? 0.3 : 0.12) * (0.7 + 0.3 * Math.sin(clock * 0.6 + b.p));
      const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
      const c = colors[b.c % colors.length];
      g.addColorStop(0, `rgba(${c},${a})`);
      g.addColorStop(0.7, `rgba(${c},${a * 0.6})`);
      g.addColorStop(1, `rgba(${c},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
    }

    ctx.strokeStyle = dark ? 'rgba(200,210,230,0.18)' : 'rgba(230,238,245,0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const st of streaks) {
      st.y += st.v * dt;
      if (st.y > H) { st.y = -st.l; st.x = rand(0, W); }
      ctx.moveTo(st.x, st.y);
      ctx.lineTo(st.x - st.l * 0.12, st.y + st.l);
    }
    ctx.stroke();

    ctx.fillStyle = dark ? 'rgba(200,210,220,0.04)' : 'rgba(210,220,228,0.1)';
    ctx.fillRect(0, 0, W, H);

    for (const d of drops) glassDrop(d.x, d.y, d.r);

    for (let i = 0; i < runners.length; i++) {
      const r = runners[i];
      // Drops on glass move in fits and starts, so speed wanders and sometimes stalls.
      r.v = Math.min(140, Math.max(8, r.v + rand(-30, 40) * dt));
      if (Math.random() < 0.01) r.v = 5;
      r.y += r.v * dt;
      r.x += Math.sin(clock * 2 + r.r * 10) * 4 * dt;
      if (r.y - r.lastY > 5) {
        r.trail.push({ x: r.x, y: r.y, r: r.r * rand(0.25, 0.5) });
        r.lastY = r.y;
        if (r.trail.length > 30) r.trail.shift();
      }
      r.trail.forEach((t, j) => {
        ctx.fillStyle = `rgba(255,255,255,${(0.14 * j) / r.trail.length})`;
        ctx.beginPath();
        ctx.arc(t.x, t.y, t.r, 0, TAU);
        ctx.fill();
      });
      glassDrop(r.x, r.y, r.r, 1.25);
      if (r.y > H + 20) runners[i] = newRunner(true);
    }

    if (dark) glow(W * 0.9, H * 0.95, Math.max(W, H) * 0.5, [255, 190, 120], 0.06);
    drawFrame(dark);
  }

  function drawFrame(dark) {
    const f = Math.max(16, Math.min(34, Math.min(W, H) * 0.035));
    const wood = dark ? '#1A1411' : '#4B3A30';
    ctx.fillStyle = wood;
    ctx.fillRect(0, 0, W, f);
    ctx.fillRect(0, 0, f, H);
    ctx.fillRect(W - f, 0, f, H);
    const m = f * 0.7;
    ctx.fillRect(W * 0.58 - m / 2, 0, m, H);
    ctx.fillRect(0, H * 0.42 - m / 2, W, m);

    const sillY = H - f * 2.4;
    ctx.fillRect(0, sillY, W, H - sillY);
    ctx.fillStyle = dark ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.1)';
    ctx.fillRect(0, sillY, W, 2);

    // A small plant on the sill.
    const px = W * 0.84, pw = f * 1.6, ph = f * 1.5;
    const leaf = dark ? '#0F1410' : '#2E3B2F';
    ctx.fillStyle = leaf;
    for (const [angle, len] of [[-0.9, 2.6], [-0.4, 3.2], [0.1, 3.4], [0.6, 3.0], [1.0, 2.4]]) {
      ctx.save();
      ctx.translate(px, sillY - ph);
      ctx.rotate(angle + Math.sin(clock * 0.8 + angle) * 0.03);
      ctx.beginPath();
      ctx.ellipse(0, -len * f * 0.4, f * 0.32, len * f * 0.4, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = dark ? '#2A1E18' : '#8A5A44';
    ctx.beginPath();
    ctx.moveTo(px - pw / 2, sillY - ph);
    ctx.lineTo(px + pw / 2, sillY - ph);
    ctx.lineTo(px + pw * 0.38, sillY);
    ctx.lineTo(px - pw * 0.38, sillY);
    ctx.closePath();
    ctx.fill();
  }

  // ---------- loop ----------

  function kind() {
    if (view.weather === 'rainy') return 'rain';
    if (view.time === 'night') return 'night';
    return 'landscape';
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000) * (reduceMotion ? 0.25 : 1);
    last = now;
    clock += dt;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const k = kind();
    if (k === 'rain') drawRain(dt);
    else if (k === 'night') drawNight(dt);
    else drawLandscape(dt);

    if (fade) {
      const p = (now - fade.start) / 1400;
      if (p >= 1) {
        fade = null;
      } else {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = 1 - p * p * (3 - 2 * p);
        ctx.drawImage(fade.image, 0, 0);
        ctx.globalAlpha = 1;
      }
    }
    requestAnimationFrame(frame);
  }

  function set(next) {
    if (next.time === view.time && next.weather === view.weather) return;
    if (W) {
      const snap = document.createElement('canvas');
      snap.width = canvas.width;
      snap.height = canvas.height;
      snap.getContext('2d').drawImage(canvas, 0, 0);
      fade = { image: snap, start: performance.now() };
    }
    view = { time: next.time, weather: next.weather };
  }

  window.addEventListener('resize', () => {
    resize();
    fade = null;
  });
  resize();
  requestAnimationFrame(frame);

  return { set };
})();
