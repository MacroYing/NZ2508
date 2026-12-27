/**
 * A small, self-contained canvas fireworks layer for the "大功告成" step.
 * No images and no external libraries.
 */
const PALETTES = [
  ['#ffd27d', '#ffb04a', '#fff2c9'],
  ['#ff6b5e', '#ff9a8b', '#ffe0d6'],
  ['#ffd9a0', '#ff8e53', '#fff7e6'],
  ['#8fd8ff', '#d7f3ff', '#ffe9b8'],
];

export function createFireworks(canvas) {
  const ctx = canvas.getContext('2d');
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let running = false;
  let raf = 0;
  let last = 0;
  let elapsed = 0;
  let nextLaunch = 0;
  let width = 0;
  let height = 0;
  let dpr = 1;
  const rockets = [];
  const sparks = [];

  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  }

  function launch() {
    const palette = PALETTES[Math.floor(Math.random() * PALETTES.length)];
    const fromLeft = Math.random() < 0.5;
    const x = width * (fromLeft ? 0.16 + Math.random() * 0.26 : 0.58 + Math.random() * 0.26);
    const y = height * (0.18 + Math.random() * 0.22);
    rockets.push({
      x,
      y: height + 8,
      tx: x + (Math.random() - 0.5) * width * 0.16,
      ty: y,
      vx: 0,
      vy: 0,
      age: 0,
      palette,
      trail: [],
    });
  }

  function explode(rocket) {
    const count = reduced ? 24 : 46 + Math.floor(Math.random() * 22);
    const power = (reduced ? 1.7 : 2.4) + Math.random() * 1.6;
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = power * (0.35 + Math.random() * 0.9);
      const palette = rocket.palette;
      sparks.push({
        x: rocket.x,
        y: rocket.y,
        px: rocket.x,
        py: rocket.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        age: 0,
        life: 0.8 + Math.random() * 0.9,
        color: palette[Math.floor(Math.random() * palette.length)],
        size: 1.1 + Math.random() * 1.2,
      });
    }
  }

  function tick(now) {
    if (!running) return;
    const dt = Math.min(0.04, Math.max(0.001, (now - last) / 1000 || 0.016));
    last = now;
    elapsed += dt;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'lighter';

    nextLaunch -= dt;
    if (nextLaunch <= 0) {
      launch();
      if (Math.random() < 0.32) setTimeout(() => running && launch(), 180);
      nextLaunch = reduced ? 1.25 : 0.52 + Math.random() * 0.45;
    }

    for (let i = rockets.length - 1; i >= 0; i -= 1) {
      const rocket = rockets[i];
      rocket.age += dt;
      const t = Math.min(1, rocket.age / (reduced ? 0.95 : 0.72));
      const eased = 1 - Math.pow(1 - t, 2.1);
      const prevX = rocket.x;
      const prevY = rocket.y;
      rocket.x = rocket.x + (rocket.tx - rocket.x) * 0.055;
      rocket.y = rocket.ty + (rocket.y - rocket.ty) * (1 - eased * 0.86);
      rocket.trail.push([rocket.x, rocket.y]);
      if (rocket.trail.length > 9) rocket.trail.shift();

      // Direct interpolation keeps the ascent lively without fiddly velocity tuning.
      if (t >= 1 || rocket.y <= rocket.ty + 1) {
        explode(rocket);
        rockets.splice(i, 1);
        continue;
      }
      ctx.strokeStyle = 'rgba(255, 224, 170, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      let started = false;
      for (const point of rocket.trail) {
        if (!started) {
          ctx.moveTo(point[0], point[1]);
          started = true;
        } else ctx.lineTo(point[0], point[1]);
      }
      ctx.lineTo(rocket.x, rocket.y);
      ctx.stroke();
      ctx.fillStyle = '#fff4d6';
      ctx.beginPath();
      ctx.arc(rocket.x, rocket.y, 1.8, 0, Math.PI * 2);
      ctx.fill();
      void prevX;
      void prevY;
    }

    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const spark = sparks[i];
      spark.age += dt;
      if (spark.age >= spark.life) {
        sparks.splice(i, 1);
        continue;
      }
      spark.px = spark.x;
      spark.py = spark.y;
      spark.vy += 78 * dt;
      spark.vx *= 0.988;
      spark.vy *= 0.988;
      spark.x += spark.vx * dt * 60;
      spark.y += spark.vy * dt * 60;
      const life = 1 - spark.age / spark.life;
      const alpha = life * life * (0.72 + 0.28 * Math.sin(elapsed * 18 + i));
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.strokeStyle = spark.color;
      ctx.lineWidth = spark.size * (0.5 + life * 0.7);
      ctx.beginPath();
      ctx.moveTo(spark.px, spark.py);
      ctx.lineTo(spark.x, spark.y);
      ctx.stroke();
      ctx.fillStyle = spark.color;
      ctx.beginPath();
      ctx.arc(spark.x, spark.y, spark.size * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    raf = requestAnimationFrame(tick);
  }

  function start() {
    if (running) return;
    running = true;
    resize();
    rockets.length = 0;
    sparks.length = 0;
    last = performance.now();
    elapsed = 0;
    nextLaunch = 0.15;
    raf = requestAnimationFrame(tick);
  }

  function stop() {
    running = false;
    cancelAnimationFrame(raf);
    rockets.length = 0;
    sparks.length = 0;
    if (ctx) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => {
    if (running) resize();
  }) : null;
  if (observer) observer.observe(canvas);

  return { start, stop, resize };
}
