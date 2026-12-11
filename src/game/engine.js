// Pure game logic: no DOM, no timers, no randomness except through `rng`.
// Every function returns a new state so the renderer can keep the previous
// one around for smooth interpolation between ticks.

export const DIRECTIONS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

export const PACES = {
  chill: { label: "Chill", start: 150, floor: 95 },
  normal: { label: "Normal", start: 115, floor: 68 },
  fast: { label: "Fast", start: 82, floor: 48 },
};

export const POINTS = { fruit: 10, bonus: 50 };
const BONUS_EVERY = 6; // a bonus star appears after every Nth fruit
export const BONUS_TICKS = 45; // ...and stays this many ticks
const MAX_QUEUED_TURNS = 3;

const same = (a, b) => a.x === b.x && a.y === b.y;
const opposite = (a, b) => a.x === -b.x && a.y === -b.y;

/** Pick a random free cell, or null when the board is full. */
export function randomFreeCell(cols, rows, occupied, rng = Math.random) {
  const taken = new Set(occupied.filter(Boolean).map((c) => c.y * cols + c.x));
  const free = cols * rows - taken.size;
  if (free <= 0) return null;
  let n = Math.floor(rng() * free);
  for (let i = 0; i < cols * rows; i++) {
    if (taken.has(i)) continue;
    if (n-- === 0) return { x: i % cols, y: Math.floor(i / cols) };
  }
  return null;
}

export function createGame({ cols = 20, rows = 20, walls = false, rng = Math.random } = {}) {
  const cy = Math.floor(rows / 2);
  const cx = Math.floor(cols / 2) - 2;
  const snake = [
    { x: cx, y: cy },
    { x: cx - 1, y: cy },
    { x: cx - 2, y: cy },
  ];
  return {
    cols,
    rows,
    walls,
    snake,
    prevSnake: snake,
    dir: DIRECTIONS.right,
    queue: [],
    food: randomFreeCell(cols, rows, snake, rng),
    bonus: null, // { x, y, ticksLeft }
    score: 0,
    fruitsEaten: 0,
    tick: 0,
    digesting: [], // segment indices where a swallowed fruit currently sits
    status: "ready", // ready | playing | paused | over | won
  };
}

/**
 * Buffer a turn. Turns are checked against the last *queued* direction, so a
 * quick "up, left" while moving right becomes two separate, legal turns
 * instead of an instant reversal into your own neck.
 */
export function queueTurn(state, dir) {
  if (state.status === "over" || state.status === "won") return state;
  const last = state.queue.length ? state.queue[state.queue.length - 1] : state.dir;
  if (same(dir, last) || opposite(dir, last)) {
    // A key in the current heading still starts or resumes the game.
    return (state.status === "ready" || state.status === "paused") && same(dir, last)
      ? { ...state, status: "playing" }
      : state;
  }
  if (state.queue.length >= MAX_QUEUED_TURNS) return state;
  return {
    ...state,
    queue: [...state.queue, dir],
    status: state.status === "ready" || state.status === "paused" ? "playing" : state.status,
  };
}

export function tickDelay(pace, fruitsEaten) {
  const p = PACES[pace] ?? PACES.normal;
  return Math.max(p.floor, p.start - fruitsEaten * 2.5);
}

/** Advance one tick. Returns { state, events } where events lists what happened. */
export function step(state, rng = Math.random) {
  if (state.status !== "playing") return { state, events: [] };

  const events = [];
  const [nextDir, ...queue] = state.queue.length ? state.queue : [state.dir];
  const head = state.snake[0];
  let next = { x: head.x + nextDir.x, y: head.y + nextDir.y };

  const outside = next.x < 0 || next.y < 0 || next.x >= state.cols || next.y >= state.rows;
  if (outside) {
    if (state.walls) {
      return { state: { ...state, dir: nextDir, queue: [], status: "over", prevSnake: state.snake }, events: ["died"] };
    }
    next = {
      x: (next.x + state.cols) % state.cols,
      y: (next.y + state.rows) % state.rows,
    };
  }

  const ateFruit = state.food && same(next, state.food);
  const ateBonus = state.bonus && same(next, state.bonus);
  const grows = ateFruit || ateBonus;

  // The tail moves out of the way this tick unless we are growing,
  // so chasing your own tail is legal.
  const body = grows ? state.snake : state.snake.slice(0, -1);
  if (body.some((c) => same(c, next))) {
    return { state: { ...state, dir: nextDir, queue: [], status: "over", prevSnake: state.snake }, events: ["died"] };
  }

  const snake = [next, ...body];
  let { food, bonus, score, fruitsEaten } = state;
  let digesting = state.digesting.map((i) => i + 1).filter((i) => i < snake.length);

  if (ateFruit) {
    score += POINTS.fruit;
    fruitsEaten += 1;
    digesting = [0, ...digesting];
    events.push("ate");
    food = randomFreeCell(state.cols, state.rows, [...snake, bonus], rng);
    if (fruitsEaten % BONUS_EVERY === 0 && !bonus) {
      const cell = randomFreeCell(state.cols, state.rows, [...snake, food], rng);
      if (cell) {
        bonus = { ...cell, ticksLeft: BONUS_TICKS };
        events.push("bonus-spawned");
      }
    }
  }

  if (ateBonus) {
    score += POINTS.bonus;
    digesting = [0, ...digesting];
    bonus = null;
    events.push("ate-bonus");
  } else if (bonus && !ateFruit) {
    bonus = bonus.ticksLeft > 1 ? { ...bonus, ticksLeft: bonus.ticksLeft - 1 } : null;
  }

  // The board may have been too full to place fruit; retry as space frees up.
  if (!food) food = randomFreeCell(state.cols, state.rows, [...snake, bonus], rng);

  let status = state.status;
  if (!food && !bonus) {
    status = "won";
    events.push("won");
  }

  return {
    state: {
      ...state,
      snake,
      prevSnake: state.snake,
      dir: nextDir,
      queue,
      food,
      bonus,
      score,
      fruitsEaten,
      digesting,
      tick: state.tick + 1,
      status,
    },
    events,
  };
}

export function setPaused(state, paused) {
  if (paused && state.status === "playing") return { ...state, status: "paused" };
  if (!paused && state.status === "paused") return { ...state, status: "playing" };
  return state;
}
