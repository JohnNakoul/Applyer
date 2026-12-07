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
      if (r.status === 401 && typeof window !== "undefined" && !location.pathname.startsWith("/login")) {
        location.href = "/login";
        return;
      }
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
  if (r.status === 401 && typeof window !== "undefined") location.href = "/login";
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const msg = (j as { error?: string }).error;
    if (msg) throw new Error(msg);
    if (r.status === 504) throw new Error("That took too long and the server stopped waiting. Try again.");
    throw new Error(`Something went wrong (${r.status}${r.statusText ? ` ${r.statusText}` : ""}). Try again.`);
  }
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

/** Short confetti burst for wins (sent applications, approvals). Respects reduced motion via CSS. */
export function confetti(count = 70) {
  if (typeof document === "undefined") return;
  const colors = ["#7c3aed", "#db2777", "#f97316", "#facc15", "#10b981", "#0ea5e9"];
  for (let i = 0; i < count; i++) {
    const el = document.createElement("div");
    el.className = "confetti-piece";
    el.style.left = `${Math.random() * 100}vw`;
    el.style.background = colors[i % colors.length];
    el.style.setProperty("--dx", `${(Math.random() - 0.5) * 300}px`);
    el.style.setProperty("--rot", `${Math.random() * 900}deg`);
    el.style.setProperty("--dur", `${1.2 + Math.random() * 1.2}s`);
    el.style.animationDelay = `${Math.random() * 0.25}s`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 3000);
  }
}
