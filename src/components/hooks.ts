"use client";

import { useCallback, useEffect, useState } from "react";

/** Fetch JSON from an API route, with optional polling. */
export function useApi<T>(url: string | null, opts: { poll?: number } = {}) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    if (!url) return;
    try {
      const r = await fetch(url, { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || r.statusText);
      setData(j);
      setError(null);
    } catch (e) {
      setError(String(e instanceof Error ? e.message : e));
    } finally {
      setLoading(false);
    }
  }, [url]);

  useEffect(() => {
    const first = setTimeout(reload, 0);
    const t = opts.poll ? setInterval(reload, opts.poll) : undefined;
    return () => {
      clearTimeout(first);
      if (t) clearInterval(t);
    };
  }, [opts.poll, reload]);

  return { data, setData, error, loading, reload };
}

export async function send<T = unknown>(url: string, method: "POST" | "PUT" | "DELETE", body?: unknown): Promise<T> {
  const r = await fetch(url, {
    method,
    headers: body instanceof FormData ? undefined : { "content-type": "application/json" },
    body: body instanceof FormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j as { error?: string }).error || r.statusText);
  return j as T;
}

/** Tiny toast store. */
type Toast = { id: number; text: string; kind: "ok" | "error" };
let listeners: ((t: Toast[]) => void)[] = [];
let toasts: Toast[] = [];
export function toast(text: string, kind: "ok" | "error" = "ok") {
  const t = { id: Date.now() + Math.random(), text, kind };
  toasts = [...toasts, t];
  listeners.forEach((l) => l(toasts));
  setTimeout(() => {
    toasts = toasts.filter((x) => x.id !== t.id);
    listeners.forEach((l) => l(toasts));
  }, 4500);
}
export function useToasts() {
  const [t, setT] = useState<Toast[]>(toasts);
  useEffect(() => {
    listeners.push(setT);
    return () => {
      listeners = listeners.filter((l) => l !== setT);
    };
  }, []);
  return t;
}
