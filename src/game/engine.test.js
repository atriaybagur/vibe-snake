import { describe, expect, it } from "vitest";
import { DIRECTIONS, createGame, queueTurn, randomFreeCell, step, setPaused, tickDelay, POINTS } from "./engine.js";

const { up, down, left, right } = DIRECTIONS;
const fixedRng = () => 0;

function playing(overrides = {}) {
  return { ...createGame({ cols: 10, rows: 10, rng: fixedRng }), status: "playing", ...overrides };
}

describe("createGame", () => {
  it("starts in the ready state with a three-segment snake and fruit off the snake", () => {
    const g = createGame({ cols: 20, rows: 20 });
    expect(g.status).toBe("ready");
    expect(g.snake).toHaveLength(3);
    expect(g.snake.some((c) => c.x === g.food.x && c.y === g.food.y)).toBe(false);
  });
});

describe("queueTurn", () => {
  it("starts the game on the first key press", () => {
    expect(queueTurn(createGame(), up).status).toBe("playing");
    expect(queueTurn(createGame(), right).status).toBe("playing");
  });

  it("ignores an instant reversal", () => {
    const g = queueTurn(playing(), left);
    expect(g.queue).toEqual([]);
  });

  it("keeps two quick turns instead of dropping one", () => {
    const g = queueTurn(queueTurn(playing(), up), left);
    expect(g.queue).toEqual([up, left]);
  });

  it("rejects a reversal relative to the last queued turn", () => {
    const g = queueTurn(queueTurn(playing(), up), down);
    expect(g.queue).toEqual([up]);
  });

  it("resumes a paused game", () => {
    const paused = setPaused(playing(), true);
    expect(paused.status).toBe("paused");
    expect(queueTurn(paused, right).status).toBe("playing");
  });
});

describe("step", () => {
  it("moves the snake one cell", () => {
    const g = playing({ food: { x: 0, y: 0 } });
    const { state } = step(g);
    expect(state.snake[0]).toEqual({ x: g.snake[0].x + 1, y: g.snake[0].y });
    expect(state.snake).toHaveLength(3);
    expect(state.prevSnake).toBe(g.snake);
  });

  it("grows and scores when eating fruit", () => {
    const g = playing();
    const head = g.snake[0];
    const { state, events } = step({ ...g, food: { x: head.x + 1, y: head.y } }, fixedRng);
    expect(events).toContain("ate");
    expect(state.snake).toHaveLength(4);
    expect(state.score).toBe(POINTS.fruit);
    expect(state.digesting).toEqual([0]);
  });

  it("wraps around the edges when walls are off", () => {
    const g = playing({ snake: [{ x: 9, y: 5 }, { x: 8, y: 5 }, { x: 7, y: 5 }], food: { x: 0, y: 0 } });
    expect(step(g).state.snake[0]).toEqual({ x: 0, y: 5 });
  });

  it("ends the game at a wall when walls are on", () => {
    const g = playing({ walls: true, snake: [{ x: 9, y: 5 }, { x: 8, y: 5 }, { x: 7, y: 5 }], food: { x: 0, y: 0 } });
    const { state, events } = step(g);
    expect(state.status).toBe("over");
    expect(events).toEqual(["died"]);
  });

  it("ends the game when the snake bites itself", () => {
    // A hook shape: heading up into its own body.
    const snake = [{ x: 5, y: 5 }, { x: 6, y: 5 }, { x: 6, y: 4 }, { x: 5, y: 4 }, { x: 4, y: 4 }];
    const g = playing({ snake, dir: left, queue: [up], food: { x: 0, y: 0 } });
    expect(step(g).state.status).toBe("over");
  });

  it("lets the head move into the cell the tail is leaving", () => {
    // A tight 2x2 loop: the head chases its own tail.
    const snake = [{ x: 5, y: 5 }, { x: 5, y: 6 }, { x: 6, y: 6 }, { x: 6, y: 5 }];
    const g = playing({ snake, dir: up, queue: [right], food: { x: 0, y: 0 } });
    const { state } = step(g);
    expect(state.status).toBe("playing");
    expect(state.snake[0]).toEqual({ x: 6, y: 5 });
  });

  it("does nothing while paused", () => {
    const g = setPaused(playing(), true);
    expect(step(g).state).toBe(g);
  });

  it("declares a win when the board is full", () => {
    // 3x1 board, snake fills two cells, fruit in the last one.
    const g = {
      ...createGame({ cols: 3, rows: 1 }),
      snake: [{ x: 1, y: 0 }, { x: 0, y: 0 }],
      food: { x: 2, y: 0 },
      status: "playing",
    };
    const { state, events } = step(g);
    expect(events).toContain("won");
    expect(state.status).toBe("won");
  });

  it("spawns a bonus star every few fruits and lets it expire", () => {
    let g = playing({ fruitsEaten: 5 });
    const head = g.snake[0];
    g = step({ ...g, food: { x: head.x + 1, y: head.y } }, fixedRng).state;
    expect(g.bonus).not.toBeNull();
    const ticks = g.bonus.ticksLeft;
    for (let i = 0; i < ticks; i++) g = step({ ...g, food: { x: 0, y: 9 } }).state;
    expect(g.bonus).toBeNull();
  });
});

describe("randomFreeCell", () => {
  it("never returns an occupied cell", () => {
    const occupied = [{ x: 0, y: 0 }, { x: 1, y: 0 }];
    for (let i = 0; i < 50; i++) {
      const c = randomFreeCell(2, 2, occupied);
      expect(c.y).toBe(1);
    }
  });

  it("returns null when the board is full", () => {
    expect(randomFreeCell(1, 1, [{ x: 0, y: 0 }])).toBeNull();
  });
});

describe("tickDelay", () => {
  it("speeds up as you eat but never past the floor", () => {
    expect(tickDelay("normal", 0)).toBeGreaterThan(tickDelay("normal", 5));
    expect(tickDelay("normal", 1000)).toBe(68);
  });
});
