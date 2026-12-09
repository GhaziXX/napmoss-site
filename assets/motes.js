// The Motesong field for napmoss.de: drifting motes; a tap lights a Spark whose burst sets off a chain.
(() => {
  const canvas = document.getElementById("sky");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const interactive = document.body.dataset.field === "play";
  const counter = document.querySelector(".chain");
  const counterValue = counter && counter.querySelector("b");

  // Mote types from design.md §7.2 (Abyss): colour carries mood, the shape carries the type.
  const TYPES = [
    { name: "basic", color: "#7FF6FF", weight: 10, reach: 1 },
    { name: "nova", color: "#FFC857", weight: 2, reach: 1.7 },
    { name: "splitter", color: "#FF5CD6", weight: 2, reach: 0.8 },
    { name: "shield", color: "#5B8CFF", weight: 2, reach: 1 },
    { name: "magnet", color: "#FF5A5A", weight: 1.5, reach: 1 },
    { name: "phantom", color: "#B48CFF", weight: 1.5, reach: 1 },
  ];
  const totalWeight = TYPES.reduce((s, t) => s + t.weight, 0);
  const pickType = () => {
    let r = Math.random() * totalWeight;
    for (const t of TYPES) if ((r -= t.weight) <= 0) return t;
    return TYPES[0];
  };

  let w = 0, h = 0, dpr = 1, unit = 1;
  const motes = [];
  const bursts = [];
  let chain = 0, chainTimer = 0;

  // A pre-rendered glow per colour, drawn with additive blending so overlapping light gets whiter (§7.1).
  const glows = new Map();
  function glow(color) {
    if (glows.has(color)) return glows.get(color);
    const s = 128, g = document.createElement("canvas");
    g.width = g.height = s;
    const c = g.getContext("2d");
    const grad = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grad.addColorStop(0, color);
    grad.addColorStop(0.18, color + "AA");
    grad.addColorStop(0.45, color + "22");
    grad.addColorStop(1, color + "00");
    c.fillStyle = grad;
    c.fillRect(0, 0, s, s);
    glows.set(color, g);
    return g;
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    unit = Math.max(0.75, Math.min(0.9, Math.min(w, h) / 700));
    const want = Math.min(190, Math.round((w * h) / (interactive ? 8500 : 16000)));
    while (motes.length < want) motes.push(spawn(true));
    motes.length = Math.min(motes.length, want);
  }

  function spawn(anywhere) {
    const type = pickType();
    return {
      type,
      x: Math.random() * w,
      y: anywhere ? Math.random() * h : h + 20,
      vx: (Math.random() - 0.5) * 0.12,
      vy: -0.04 - Math.random() * 0.1,
      phase: Math.random() * Math.PI * 2,
      alive: true,
      fade: anywhere ? 1 : 0,
      shield: type.name === "shield" ? 1 : 0,
    };
  }

  // A burst grows to its reach and fades; any mote inside it lights next (generation + 1).
  let nextId = 1;
  function burst(x, y, color, gen, reach, pull) {
    bursts.push({ id: nextId++, x, y, color, gen, t: 0, life: 1300, max: 92 * unit * reach, pull: !!pull });
    if (gen > 0) {
      chain += 1;
      chainTimer = 1800;
      if (counter) { counterValue.textContent = chain; counter.classList.add("on"); }
    }
    note(gen);
  }

  // The rules follow the game (GLOSSARY.md): a Shield's first burst only breaks its ring, a different burst lights it;
  // a Phantom ignores the Spark and the first bursts; a Magnet pulls nearby motes in; a Splitter throws three more bursts.
  function light(m, b) {
    if (!m.alive) return;
    if (m.type.name === "phantom" && b.gen < 1) return;
    if (m.shield > 0) { m.shield = 0; m.brokenBy = b.id; m.flash = 1; return; }
    if (m.brokenBy === b.id) return;
    const gen = b.gen + 1;
    m.alive = false;
    const delay = reduce ? 0 : 90;
    setTimeout(() => {
      burst(m.x, m.y, m.type.color, gen, m.type.reach, m.type.name === "magnet");
      if (m.type.name === "splitter") {
        const a = Math.atan2(m.vy, m.vx);
        for (let k = 0; k < 3; k++) {
          const ang = a + k * Math.PI * 2 / 3;
          burst(m.x + Math.cos(ang) * 30 * unit, m.y + Math.sin(ang) * 30 * unit, m.type.color, gen, 0.55);
        }
      }
    }, delay);
  }

  // Music-box notes, off until the visitor turns sound on (§8: pitch climbs with the chain).
  let audio = null, soundOn = false, lastNote = 0;
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33, 36];
  function note(gen) {
    if (!soundOn || !audio) return;
    const now = audio.currentTime;
    if (now - lastNote < 0.035) return;
    lastNote = now;
    const freq = 523.25 * Math.pow(2, SCALE[Math.min(gen, SCALE.length - 1)] / 12);
    const o = audio.createOscillator(), o2 = audio.createOscillator(), g = audio.createGain();
    o.type = "sine"; o2.type = "triangle";
    o.frequency.value = freq; o2.frequency.value = freq * 2.01;
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(0.06, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
    o.connect(g); o2.connect(g); g.connect(audio.destination);
    o.start(now); o2.start(now); o.stop(now + 1); o2.stop(now + 1);
  }
  const soundButton = document.querySelector(".sound");
  if (soundButton) {
    const show = () => { soundButton.textContent = soundOn ? "♪ Sound on" : "♪ Sound off"; soundButton.setAttribute("aria-pressed", soundOn); };
    soundButton.addEventListener("click", (e) => {
      e.stopPropagation();
      soundOn = !soundOn;
      if (soundOn && !audio) audio = new (window.AudioContext || window.webkitAudioContext)();
      show();
      if (soundOn) note(3);
    });
    show();
  }

  function drawMote(m, t, g = ctx, u = unit) {
    const c = m.type.color;
    const breathe = reduce ? 1 : 0.85 + 0.15 * Math.sin(t * 0.0016 + m.phase);
    const r = 3.4 * u;
    const a = m.fade * (m.type.name === "phantom" ? 0.45 + 0.4 * Math.abs(Math.sin(t * 0.001 + m.phase)) : 1);
    g.globalAlpha = a * 0.75 * breathe;
    const gs = 26 * u * breathe;
    g.drawImage(glow(c), m.x - gs, m.y - gs, gs * 2, gs * 2);
    g.globalAlpha = a;
    g.strokeStyle = c;
    g.fillStyle = c;
    g.lineWidth = 1.4 * u;
    g.beginPath();
    if (m.type.name === "phantom") { g.arc(m.x, m.y, r * 1.1, 0, Math.PI * 2); g.stroke(); }
    else { g.arc(m.x, m.y, r, 0, Math.PI * 2); g.fill(); }
    switch (m.type.name) {
      case "nova":
        for (let i = 0; i < 4; i++) {
          const ang = i * Math.PI / 2 + Math.PI / 4;
          g.beginPath();
          g.moveTo(m.x + Math.cos(ang) * r * 1.7, m.y + Math.sin(ang) * r * 1.7);
          g.lineTo(m.x + Math.cos(ang) * r * 3, m.y + Math.sin(ang) * r * 3);
          g.stroke();
        }
        break;
      case "splitter":
        for (const s of [0, Math.PI * 2 / 3, Math.PI * 4 / 3]) {
          const ang = t * 0.002 + m.phase + s;
          g.beginPath();
          g.arc(m.x + Math.cos(ang) * r * 2.6, m.y + Math.sin(ang) * r * 2.6, r * 0.45, 0, Math.PI * 2);
          g.fill();
        }
        break;
      case "shield":
        g.globalAlpha = a * (m.shield > 0 ? 1 : 0.25) + (m.flash || 0);
        g.beginPath(); g.arc(m.x, m.y, r * 2.4, 0, Math.PI * 2); g.stroke();
        break;
      case "magnet":
        for (const s of [-1, 1]) {
          g.beginPath();
          g.moveTo(m.x + s * r * 3.2, m.y - r * 1.2);
          g.lineTo(m.x + s * r * 2, m.y);
          g.lineTo(m.x + s * r * 3.2, m.y + r * 1.2);
          g.stroke();
        }
        break;
    }
    if (m.flash) m.flash = Math.max(0, m.flash - 0.05);
  }

  function drawBurst(b) {
    const p = Math.min(1, b.t / b.life);
    const grow = 1 - Math.pow(1 - Math.min(1, p * 2.2), 3);
    const r = b.max * grow;
    const fade = p < 0.45 ? 1 : 1 - (p - 0.45) / 0.55;
    ctx.globalAlpha = 0.9 * fade;
    ctx.drawImage(glow(b.color), b.x - r * 1.25, b.y - r * 1.25, r * 2.5, r * 2.5);
    ctx.globalAlpha = 0.55 * fade;
    ctx.strokeStyle = b.color;
    ctx.lineWidth = 1.5 * unit;
    ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, Math.PI * 2); ctx.stroke();
    if (b.gen === 0) {
      ctx.globalAlpha = fade;
      ctx.drawImage(glow("#FFF4E0"), b.x - r * 0.6, b.y - r * 0.6, r * 1.2, r * 1.2);
    }
    return r;
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(50, now - last);
    last = now;
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = "lighter";

    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      b.t += dt;
      const r = drawBurst(b);
      const r2 = r * r;
      for (const m of motes) {
        if (!m.alive) continue;
        const dx = m.x - b.x, dy = m.y - b.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < r2 && b.t < b.life * 0.5) light(m, b);
        else if (b.pull && b.t < 500 && d2 < 4 * b.max * b.max) { m.x -= dx * 0.04; m.y -= dy * 0.04; }
      }
      if (b.t >= b.life) bursts.splice(i, 1);
    }

    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      if (!m.alive) { if (bursts.length === 0 && Math.random() < 0.02) motes[i] = spawn(false); continue; }
      if (!reduce) {
        m.x += m.vx * dt * 0.06 * 6;
        m.y += m.vy * dt * 0.06 * 6;
        if (m.y < -20) { motes[i] = spawn(false); continue; }
        if (m.x < -20) m.x = w + 20; else if (m.x > w + 20) m.x = -20;
      }
      if (m.fade < 1) m.fade = Math.min(1, m.fade + dt / 900);
      drawMote(m, now);
    }
    ctx.globalAlpha = 1;

    if (chainTimer > 0) {
      chainTimer -= dt;
      if (chainTimer <= 0 && bursts.length === 0) {
        if (counter) counter.classList.remove("on");
        chain = 0;
      } else if (chainTimer <= 0) chainTimer = 200;
    }
    requestAnimationFrame(frame);
  }

  // One tap per chain, like the game: the Spark goes off where you tap, if nothing is burning.
  document.addEventListener("pointerdown", (e) => {
    if (!interactive) return;
    if (e.target.closest("a, button, .card, input, label")) return;
    if (bursts.length > 0) return;
    chain = 0;
    burst(e.clientX, e.clientY, "#FFFFFF", 0, 1.1);
  });

  window.addEventListener("resize", resize);
  resize();
  requestAnimationFrame(frame);

  // The legend on the home page draws each mote type on its own little canvas.
  document.querySelectorAll("canvas[data-mote]").forEach((c) => {
    const type = TYPES.find((x) => x.name === c.dataset.mote);
    const size = 28, k = window.devicePixelRatio || 1;
    c.width = c.height = size * k;
    const g = c.getContext("2d");
    g.scale(k, k);
    g.globalCompositeOperation = "lighter";
    drawMote({ x: size / 2, y: size / 2, type, phase: 0, fade: 1, shield: 1 }, 0, g, 0.8);
  });
})();
