"use client";

import { useCallback, useEffect, useRef, useState, type DependencyList } from "react";

type State<T> = { key: string | null; data: T | undefined; error: Error | null };

/**
 * Fetch data on mount / when `deps` change, with optional polling (paused while
 * the tab is hidden). Keeps the previous data visible while refreshing.
 */
export function useApiData<T>(
  fetcher: () => Promise<T>,
  deps: DependencyList,
  options: { pollMs?: number; enabled?: boolean } = {},
) {
  const { pollMs, enabled = true } = options;
  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  const key = JSON.stringify(deps);
  const [nonce, setNonce] = useState(0);
  const [state, setState] = useState<State<T>>({ key: null, data: undefined, error: null });

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const run = () => {
      fetcherRef.current().then(
        (data) => {
          if (active) setState({ key, data, error: null });
        },
        (error: unknown) => {
          if (!active) return;
          if (error instanceof DOMException && error.name === "AbortError") return;
          const err = error instanceof Error ? error : new Error(String(error));
          setState((s) => ({ key, data: s.key === key ? s.data : undefined, error: err }));
        },
      );
    };
    run();
    let timer: ReturnType<typeof setInterval> | undefined;
    if (pollMs) {
      timer = setInterval(() => {
        if (document.visibilityState === "visible") run();
      }, pollMs);
    }
    return () => {
      active = false;
      if (timer) clearInterval(timer);
    };
  }, [key, enabled, pollMs, nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  const mutate = useCallback(
    (updater: (prev: T | undefined) => T | undefined) =>
      setState((s) => ({ ...s, data: updater(s.data) })),
    [],
  );

  const current = state.key === key;
  return {
    data: current ? state.data : undefined,
    error: current ? state.error : null,
    loading: enabled && !current,
    reload,
    mutate,
  };
}

/** Returns `value` after it has stopped changing for `ms` milliseconds. */
export function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}
