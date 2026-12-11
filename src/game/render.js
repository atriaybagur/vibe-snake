import { BONUS_TICKS } from "./engine.js";

// Canvas renderer. Draws a game state, interpolated `alpha` of the way
// between the previous tick and the current one, so motion is smooth
// regardless of tick speed or display refresh rate.

export const COLORS = {
  board: "#2A1838",
  boardAlt: "#2F1C3F",
  head: "#FF6A4D",
  tail: "#FFB531",
  dead: "#8E7B9C",
  shadow: "rgba(12, 4, 20, 0.35)",
  bodyShadow: "#1D1028",
  fruit: "#6FE0AE",
  fruitShade: "#3DB487",
  leaf: "#1E7A55",
  star: "#FFD15C",
  starRing: "rgba(255, 209, 92, 0.35)",
  eyeWhite: "#FFF6EC",
  pupil: "#2A1838",
  tongue: "#FF4F7B",
};

const hexToRgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const RGB = Object.fromEntries(
  Object.entries(COLORS)
    .filter(([, v]) => v.startsWith("#"))
    .map(([k, v]) => [k, hexToRgb(v)]),
);
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const rgb = ([r, g, b], lift = 0) =>
  `rgb(${Math.min(255, r + lift)}, ${Math.min(255, g + lift)}, ${Math.min(255, b + lift)})`;

/** Segment positions in cell units, interpolated between ticks. */
function snakePoints(state, alpha) {
  const { snake, prevSnake, cols, rows } = state;
  return snake.map((cur, i) => {
    const prev = prevSnake[i] ?? cur;
    let dx = cur.x - prev.x;
    let dy = cur.y - prev.y;
    // Moving across a wrapped edge: travel the short way round.
    if (dx > 1) dx -= cols;
    if (dx < -1) dx += cols;
    if (dy > 1) dy -= rows;
    if (dy < -1) dy += rows;
    return { x: prev.x + dx * alpha, y: prev.y + dy * alpha };
  });
}

function drawBoard(ctx, state, cell) {
  ctx.fillStyle = COLORS.board;
  ctx.fillRect(0, 0, state.cols * cell, state.rows * cell);
  ctx.fillStyle = COLORS.boardAlt;
  for (let y = 0; y < state.rows; y++) {
    for (let x = (y % 2); x < state.cols; x += 2) {
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }
  }
}

function drawFruit(ctx, food, cell, now, bornAt, calm) {
  const age = Math.min(1, (now - bornAt) / 260);
  const pop = calm ? 1 : easeOutBack(age);
  const bob = calm ? 0 : Math.sin(now / 320) * 0.04;
  const cx = (food.x + 0.5) * cell;
  const cy = (food.y + 0.5 + bob) * cell;
  const r = cell * 0.36 * pop;
  if (r <= 0) return;

  ctx.fillStyle = COLORS.shadow;
  ctx.beginPath();
  ctx.ellipse(cx, (food.y + 0.86) * cell, r * 0.8, r * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = COLORS.fruitShade;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.fruit;
  ctx.beginPath();
  ctx.arc(cx - r * 0.12, cy - r * 0.12, r * 0.86, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.beginPath();
  ctx.ellipse(cx - r * 0.38, cy - r * 0.38, r * 0.2, r * 0.13, -0.7, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = COLORS.leaf;
  ctx.beginPath();
  ctx.ellipse(cx + r * 0.35, cy - r * 1.02, r * 0.42, r * 0.2, -0.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawStar(ctx, bonus, cell, now, calm) {
  const cx = (bonus.x + 0.5) * cell;
  const cy = (bonus.y + 0.5) * cell;
  const urgent = bonus.ticksLeft < 12;
  if (urgent && !calm && Math.floor(now / 140) % 2 === 0) return;

  // Ring showing the time left.
  ctx.strokeStyle = COLORS.starRing;
  ctx.lineWidth = cell * 0.07;
  ctx.beginPath();
  ctx.arc(cx, cy, cell * 0.46, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * bonus.ticksLeft) / BONUS_TICKS);
  ctx.stroke();

  const spin = calm ? 0 : now / 900;
  const outer = cell * (0.4 + (calm ? 0 : Math.sin(now / 180) * 0.025));
  const inner = outer * 0.48;
  ctx.fillStyle = COLORS.star;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = spin + (i * Math.PI) / 5 - Math.PI / 2;
    const rad = i % 2 ? inner : outer;
    ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.lineJoin = "round";
  ctx.lineWidth = cell * 0.06;
  ctx.strokeStyle = COLORS.star;
  ctx.stroke();
  ctx.fill();
}

function drawSnake(ctx, state, cell, alpha, now, deadFor) {
  const pts = snakePoints(state, alpha);
  const n = pts.length;
  const deadMix = deadFor == null ? 0 : Math.min(1, deadFor / 450);

  const width = (i) => {
    const t = n > 1 ? i / (n - 1) : 0;
    let w = 0.86 - 0.34 * t * t;
    for (const d of state.digesting) {
      const at = d + alpha;
      w += Math.max(0, 1 - Math.abs(i - at)) * 0.2;
    }
    return w * cell;
  };
  // Opaque colours only: overlapping translucent joints would show as dots.
  const color = (i, lift = 0, shine = 0) => {
    const t = n > 1 ? i / (n - 1) : 0;
    const base = mix(mix(RGB.head, RGB.tail, Math.pow(t, 0.8)), RGB.dead, deadMix);
    return rgb(mix(base, RGB.eyeWhite, shine), lift);
  };
  const center = (p) => ({ x: (p.x + 0.5) * cell, y: (p.y + 0.5) * cell });
  const joined = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) < 1.5;

  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Shadow, body and a soft highlight along the back, each drawn from tail
  // to head so nearer segments overlap the ones behind them.
  const passes = [
    { offX: 0, offY: cell * 0.1, scale: 1, paint: () => COLORS.bodyShadow },
    { offX: 0, offY: 0, scale: 1, paint: (i) => color(i, i % 2 ? 0 : 8) },
    { offX: -cell * 0.07, offY: -cell * 0.09, scale: 0.32, paint: (i) => color(i, 0, 0.3) },
  ];
  for (const pass of passes) {
    if (pass === passes[0]) {
      // The head's shadow belongs under the body, not on top of the neck.
      const h = center(pts[0]);
      ctx.fillStyle = COLORS.bodyShadow;
      ctx.beginPath();
      ctx.arc(h.x, h.y + pass.offY, width(0) * 0.56, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = n - 1; i >= 1; i--) {
      const a = center(pts[i]);
      ctx.fillStyle = ctx.strokeStyle = pass.paint(i);
      const w = width(i) * pass.scale;
      if (joined(pts[i], pts[i - 1])) {
        const b = center(pts[i - 1]);
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(a.x + pass.offX, a.y + pass.offY);
        ctx.lineTo(b.x + pass.offX, b.y + pass.offY);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(a.x + pass.offX, a.y + pass.offY, w / 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawHead(ctx, center(pts[0]), state.dir, cell, now, deadFor != null, color(0), width(0) * 0.56);
}

function drawHead(ctx, c, dir, cell, now, dead, fill, r) {
  const px = -dir.y;
  const py = dir.x;

  // Tongue flick every couple of seconds.
  const flick = (now % 2400) / 2400;
  if (!dead && flick < 0.08) {
    const len = cell * (0.35 + Math.sin((flick / 0.08) * Math.PI) * 0.25);
    const sx = c.x + dir.x * cell * 0.36;
    const sy = c.y + dir.y * cell * 0.36;
    const ex = sx + dir.x * len;
    const ey = sy + dir.y * len;
    ctx.strokeStyle = COLORS.tongue;
    ctx.lineWidth = cell * 0.07;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex + (dir.x + px) * cell * 0.1, ey + (dir.y + py) * cell * 0.1);
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex + (dir.x - px) * cell * 0.1, ey + (dir.y - py) * cell * 0.1);
    ctx.stroke();
  }

  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255, 246, 236, 0.22)";
  ctx.beginPath();
  ctx.arc(c.x - r * 0.28, c.y - r * 0.32, r * 0.42, 0, Math.PI * 2);
  ctx.fill();

  const blinking = !dead && now % 3700 < 130;
  for (const side of [-1, 1]) {
    const ex = c.x + dir.x * cell * 0.1 + px * side * cell * 0.19;
    const ey = c.y + dir.y * cell * 0.1 + py * side * cell * 0.19;
    if (dead) {
      const s = cell * 0.08;
      ctx.strokeStyle = COLORS.pupil;
      ctx.lineWidth = cell * 0.05;
      ctx.beginPath();
      ctx.moveTo(ex - s, ey - s);
      ctx.lineTo(ex + s, ey + s);
      ctx.moveTo(ex + s, ey - s);
      ctx.lineTo(ex - s, ey + s);
      ctx.stroke();
      continue;
    }
    ctx.fillStyle = COLORS.eyeWhite;
    ctx.beginPath();
    ctx.ellipse(ex, ey, cell * 0.12, blinking ? cell * 0.025 : cell * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
    if (!blinking) {
      ctx.fillStyle = COLORS.pupil;
      ctx.beginPath();
      ctx.arc(ex + dir.x * cell * 0.045, ey + dir.y * cell * 0.045, cell * 0.065, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

/** Spawn a burst of particles at a cell. Mutates `particles`. */
export function burst(particles, cell, color, count = 14) {
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
    const speed = 2.5 + Math.random() * 3.5;
    particles.push({
      x: cell.x + 0.5,
      y: cell.y + 0.5,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      life: 1,
      size: 0.08 + Math.random() * 0.08,
      color,
    });
  }
}

function drawParticles(ctx, particles, cell, dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.9;
    p.vy *= 0.9;
    p.life -= dt * 2.2;
    if (p.life <= 0) {
      particles.splice(i, 1);
      continue;
    }
    ctx.globalAlpha = p.life;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x * cell, p.y * cell, p.size * cell * (0.5 + p.life * 0.5), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/**
 * Draw one frame.
 * fx: { particles, foodBornAt, diedAt, calm } — calm = prefers-reduced-motion.
 */
export function draw(ctx, { state, alpha, now, dt, size, dpr, fx }) {
  const cell = size / state.cols;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const deadFor = fx.diedAt == null ? null : now - fx.diedAt;
  if (!fx.calm && deadFor != null && deadFor < 320) {
    const k = (1 - deadFor / 320) * cell * 0.18;
    ctx.translate((Math.random() - 0.5) * k, (Math.random() - 0.5) * k);
  }

  drawBoard(ctx, state, cell);
  if (state.food) drawFruit(ctx, state.food, cell, now, fx.foodBornAt, fx.calm);
  if (state.bonus) drawStar(ctx, state.bonus, cell, now, fx.calm);
  drawSnake(ctx, state, cell, alpha, now, deadFor);
  drawParticles(ctx, fx.particles, cell, dt / 1000);
}
