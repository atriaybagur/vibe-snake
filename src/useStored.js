import { useCallback, useState } from "react";

/** useState that persists to localStorage (and survives private mode errors). */
export function useStored(key, initial) {
  const [value, setValue] = useState(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw == null ? initial : JSON.parse(raw);
    } catch {
      return initial;
    }
  });

  const set = useCallback(
    (next) => {
      setValue((prev) => {
        const v = typeof next === "function" ? next(prev) : next;
        try {
          localStorage.setItem(key, JSON.stringify(v));
        } catch {
          // Storage unavailable: keep the value for this session only.
        }
        return v;
      });
    },
    [key],
  );

  return [value, set];
}
