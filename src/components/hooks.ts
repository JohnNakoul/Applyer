"use client";

import { useCallback, useEffect, useState } from "react";

// Components that ask for the same URL at the same moment (e.g. the sidebar and the home page both
// polling /api/status) share one request instead of hitting the server twice.
const inflight = new Map<string, { at: number; p: Promise<Response> }>();
// Last answer per URL: polls send its tag, and the server replies "not modified" (no body) when nothing changed.
const lastBody = new Map<string, { etag: string; text: string }>();
async function conditionalFetch(url: string): Promise<Response> {
  const prev = lastBody.get(url);
  const r = await fetch(url, { cache: "no-store", headers: prev ? { "if-none-match": prev.etag } : {} });
  if (r.status === 304 && prev) return new Response(prev.text, { status: 200, headers: { "content-type": "application/json" } });
  const etag = r.headers.get("etag");
  if (r.ok && etag) {
    const text = await r.clone().text();
    if (text.length < 2_000_000) lastBody.set(url, { etag, text });
  }
  return r;
}
function sharedFetch(url: string): Promise<Response> {
  const hit = inflight.get(url);
  if (hit && Date.now() - hit.at < 1500) return hit.p.then((r) => r.clone());
  const p = conditionalFetch(url);
  inflight.set(url, { at: Date.now(), p });
  return p.then((r) => r.clone());
}

/**
 * Fetch JSON from an API route, with optional polling. Polling pauses while the tab is hidden
 * (saves database time on the free plan) and refreshes right away when you come back.
 */
export function useApi<T>(url: string | null, opts: { poll?: number } = {}) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    if (!url) return;
    try {
      const r = await sharedFetch(url);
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
    const t = opts.poll ? setInterval(() => document.visibilityState === "visible" && reload(), opts.poll) : undefined;
    const onShow = () => opts.poll && document.visibilityState === "visible" && reload();
    document.addEventListener("visibilitychange", onShow);
    return () => {
      clearTimeout(first);
      if (t) clearInterval(t);
      document.removeEventListener("visibilitychange", onShow);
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
