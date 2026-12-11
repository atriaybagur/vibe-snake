import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Pause, Play, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { DIRECTIONS, PACES, createGame, queueTurn, setPaused, step, tickDelay } from "./game/engine.js";
import { COLORS, burst, draw } from "./game/render.js";
import { sfx } from "./game/sound.js";
import { useStored } from "./useStored.js";

const KEY_DIRS = {
  ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
  w: "up", s: "down", a: "left", d: "right",
  W: "up", S: "down", A: "left", D: "right",
};

const WALL_OPTIONS = [
  { value: false, label: "Wrap" },
  { value: true, label: "Walls" },
];

const prefersCalm = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

export default function SnakeGame() {
  const [pace, setPace] = useStored("vibe-snake:pace", "normal");
  const [walls, setWalls] = useStored("vibe-snake:walls", false);
  const [soundOn, setSoundOn] = useStored("vibe-snake:sound", true);
  const [bests, setBests] = useStored("vibe-snake:bests", {});
  const bestKey = `${pace}:${walls ? "walls" : "wrap"}`;
  const best = bests[bestKey] ?? 0;

  const [status, setStatus] = useState("ready");
  const [score, setScore] = useState(0);
  const [newBest, setNewBest] = useState(false);

  const canvasRef = useRef(null);
  const boardRef = useRef(null);
  const gameRef = useRef(null);
  const fxRef = useRef({ particles: [], foodBornAt: 0, diedAt: null, calm: prefersCalm() });
  const accRef = useRef(0);

  // Values the animation loop needs without restarting it.
  const live = useRef({});
  live.current = { pace, soundOn, best, bestKey };

  const sync = useCallback((g) => {
    setStatus(g.status);
    setScore(g.score);
  }, []);

  const restart = useCallback(() => {
    gameRef.current = createGame({ cols: 20, rows: 20, walls });
    accRef.current = 0;
    Object.assign(fxRef.current, { particles: [], foodBornAt: performance.now(), diedAt: null });
    setNewBest(false);
    sync(gameRef.current);
  }, [walls, sync]);

  // A new game whenever the rules change.
  useEffect(() => restart(), [restart, pace]);

  const turn = useCallback(
    (name) => {
      const g = gameRef.current;
      if (!g) return;
      if (live.current.soundOn) sfx.unlock();
      const next = queueTurn(g, DIRECTIONS[name]);
      if (next !== g) {
        gameRef.current = next;
        if (next.status !== g.status) sync(next);
      }
    },
    [sync],
  );

  const togglePause = useCallback(() => {
    const g = gameRef.current;
    if (!g) return;
    if (g.status === "over" || g.status === "won") return restart();
    if (g.status === "ready") return turn(Object.keys(DIRECTIONS).find((k) => DIRECTIONS[k] === g.dir));
    gameRef.current = setPaused(g, g.status === "playing");
    sync(gameRef.current);
  }, [restart, sync, turn]);

  // Keyboard.
  useEffect(() => {
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const onButton = e.target instanceof HTMLElement && e.target.closest("button, input, select");
      if (KEY_DIRS[e.key]) {
        e.preventDefault();
        turn(KEY_DIRS[e.key]);
      } else if ((e.key === " " || e.key === "Enter") && !onButton) {
        e.preventDefault();
        togglePause();
      } else if (e.key === "p" || e.key === "P" || e.key === "Escape") {
        const g = gameRef.current;
        if (g?.status === "playing" || g?.status === "paused") togglePause();
      } else if (e.key === "r" || e.key === "R") {
        restart();
      } else if (e.key === "m" || e.key === "M") {
        setSoundOn((on) => !on);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [turn, togglePause, restart, setSoundOn]);

  // Pause when the tab is hidden or the window loses focus.
  useEffect(() => {
    const pause = () => {
      const g = gameRef.current;
      if (g?.status === "playing") {
        gameRef.current = setPaused(g, true);
        sync(gameRef.current);
      }
    };
    const onVisibility = () => document.hidden && pause();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", pause);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", pause);
    };
  }, [sync]);

  // Swipes on the board: a turn fires as soon as the finger has moved far
  // enough, and the origin resets so you can chain turns without lifting.
  useEffect(() => {
    const el = boardRef.current;
    if (!el) return;
    let origin = null;
    let moved = false;
    const start = (e) => {
      const t = e.touches[0];
      origin = { x: t.clientX, y: t.clientY };
      moved = false;
    };
    const move = (e) => {
      if (!origin) return;
      e.preventDefault();
      const t = e.touches[0];
      const dx = t.clientX - origin.x;
      const dy = t.clientY - origin.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return;
      turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
      origin = { x: t.clientX, y: t.clientY };
      moved = true;
    };
    const end = (e) => {
      if (origin && !moved && e.target === canvasRef.current) {
        const s = gameRef.current?.status;
        if (s === "ready" || s === "paused") togglePause();
      }
      origin = null;
    };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end);
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
    };
  }, [turn, togglePause]);

  // Keep the canvas crisp at any size and pixel density.
  const sizeRef = useRef({ size: 400, dpr: 1 });
  useEffect(() => {
    const canvas = canvasRef.current;
    const ro = new ResizeObserver(([entry]) => {
      const size = entry.contentRect.width;
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      canvas.width = Math.round(size * dpr);
      canvas.height = Math.round(size * dpr);
      sizeRef.current = { size, dpr };
    });
    ro.observe(canvas);
    return () => ro.disconnect();
  }, []);

  // The loop: fixed-step game ticks, rendered every animation frame.
  useEffect(() => {
    const ctx = canvasRef.current.getContext("2d");
    const fx = fxRef.current;
    const motionQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const onMotion = () => (fx.calm = motionQuery.matches);
    motionQuery?.addEventListener?.("change", onMotion);

    let raf;
    let last = performance.now();
    const frame = (now) => {
      const dt = Math.min(now - last, 250);
      last = now;
      let g = gameRef.current;
      if (!g) {
        raf = requestAnimationFrame(frame);
        return;
      }
      const { pace, soundOn } = live.current;

      if (g.status === "playing") {
        accRef.current += dt;
        let delay = tickDelay(pace, g.fruitsEaten);
        while (accRef.current >= delay && g.status === "playing") {
          accRef.current -= delay;
          const before = g;
          const result = step(g);
          g = result.state;
          for (const ev of result.events) {
            if (ev === "ate") {
              burst(fx.particles, before.food, COLORS.fruit, fx.calm ? 0 : 14);
              fx.foodBornAt = now;
              if (soundOn) sfx.eat();
            } else if (ev === "ate-bonus") {
              burst(fx.particles, before.bonus, COLORS.star, fx.calm ? 0 : 24);
              if (soundOn) sfx.bonus();
            } else if (ev === "bonus-spawned") {
              if (soundOn) sfx.bonusAppears();
            } else if (ev === "died") {
              fx.diedAt = now;
              if (soundOn) sfx.die();
            } else if (ev === "won") {
              if (soundOn) sfx.win();
            }
          }
          delay = tickDelay(pace, g.fruitsEaten);
        }
        if (g !== gameRef.current) {
          gameRef.current = g;
          if (g.status !== "playing") accRef.current = 0;
          if (g.status === "over" || g.status === "won") {
            const { best, bestKey } = live.current;
            if (g.score > best) {
              setBests((b) => ({ ...b, [bestKey]: g.score }));
              setNewBest(true);
            }
          }
          sync(g);
        }
      }

      const alpha = g.status === "over" || g.status === "won" ? 1 : Math.min(1, accRef.current / tickDelay(pace, g.fruitsEaten));
      const { size, dpr } = sizeRef.current;
      draw(ctx, { state: g, alpha, now, dt, size, dpr, fx });
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      motionQuery?.removeEventListener?.("change", onMotion);
    };
  }, [sync, setBests]);

  const shownBest = Math.max(best, status === "playing" || status === "paused" ? score : 0);
  const midGame = status === "playing" || status === "paused";

  return (
    <main className="app">
      <header className="top">
        <h1 className="wordmark">vibe snake</h1>
        <dl className="scores">
          <div className="score">
            <dt>Score</dt>
            <dd key={score} className="pop">{score}</dd>
          </div>
          <div className="score best">
            <dt>Best</dt>
            <dd>{shownBest}</dd>
          </div>
        </dl>
      </header>

      <div className="board" ref={boardRef}>
        <canvas ref={canvasRef} aria-label="Snake board" role="img" />
        <Overlay status={status} score={score} best={best} newBest={newBest} onStart={togglePause} onRestart={restart} />
      </div>

      <div className="controls">
        <Segmented
          label="Pace"
          value={pace}
          onChange={setPace}
          options={Object.entries(PACES).map(([value, p]) => ({ value, label: p.label }))}
        />
        <Segmented label="Edges" value={walls} onChange={setWalls} options={WALL_OPTIONS} />
        <div className="icon-buttons">
          <button
            className="icon"
            onClick={togglePause}
            aria-label={status === "playing" ? "Pause" : "Play"}
            title={status === "playing" ? "Pause (Space)" : "Play (Space)"}
          >
            {status === "playing" ? <Pause /> : <Play />}
          </button>
          <button className="icon" onClick={restart} aria-label="Restart" title="Restart (R)">
            <RotateCcw />
          </button>
          <button
            className="icon"
            onClick={() => setSoundOn(!soundOn)}
            aria-label={soundOn ? "Mute sound" : "Turn sound on"}
            aria-pressed={!soundOn}
            title={soundOn ? "Mute (M)" : "Sound on (M)"}
          >
            {soundOn ? <Volume2 /> : <VolumeX />}
          </button>
        </div>
      </div>
      {midGame && <p className="settings-note">Changing pace or edges starts a new game.</p>}

      <DPad onTurn={turn} />

      <p className="keys">
        <span><kbd>←</kbd><kbd>↑</kbd><kbd>↓</kbd><kbd>→</kbd> or <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> to steer</span>
        <span><kbd>Space</kbd> to pause</span>
        <span><kbd>R</kbd> to restart</span>
        <span><kbd>M</kbd> to mute</span>
      </p>
    </main>
  );
}

function Overlay({ status, score, best, newBest, onStart, onRestart }) {
  if (status === "playing") return null;
  return (
    <div className={`overlay overlay-${status}`}>
      {status === "ready" && (
        <>
          <p className="overlay-title">
            <span className="for-keys">Press an arrow key to start</span>
            <span className="for-touch">Swipe or tap an arrow to start</span>
          </p>
          <p className="overlay-sub">Eat fruit to grow. Catch a star before it fades for 50 points.</p>
        </>
      )}
      {status === "paused" && (
        <>
          <p className="overlay-title">Paused</p>
          <button className="primary" onClick={onStart}>
            <Play /> Resume
          </button>
        </>
      )}
      {(status === "over" || status === "won") && (
        <>
          <p className="overlay-title">{status === "won" ? "You filled the board" : "Game over"}</p>
          <p className="overlay-score">{score}</p>
          <p className="overlay-sub">{newBest ? "That's a new best." : `Your best is ${best}.`}</p>
          <button className="primary" onClick={onRestart} autoFocus>
            <RotateCcw /> Play again
          </button>
        </>
      )}
    </div>
  );
}

function Segmented({ label, value, options, onChange }) {
  return (
    <fieldset className="segmented">
      <legend>{label}</legend>
      {options.map((o) => (
        <button key={String(o.value)} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </fieldset>
  );
}

function DPad({ onTurn }) {
  const press = (dir) => (e) => {
    e.preventDefault();
    onTurn(dir);
  };
  return (
    <div className="dpad" aria-label="Direction pad">
      <button className="up" onPointerDown={press("up")} aria-label="Up"><ArrowUp /></button>
      <button className="left" onPointerDown={press("left")} aria-label="Left"><ArrowLeft /></button>
      <button className="down" onPointerDown={press("down")} aria-label="Down"><ArrowDown /></button>
      <button className="right" onPointerDown={press("right")} aria-label="Right"><ArrowRight /></button>
    </div>
  );
}
