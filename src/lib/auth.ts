import { createHash, createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { get, run, runAs, seedCompaniesIfEmpty, sysGet, sysSet } from "./db";

/**
 * Accounts: email + password (scrypt), and a signed, httpOnly session cookie.
 * The Chrome extension authenticates with a bearer token you create on the Extension page.
 */

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
export const SESSION_COOKIE = "applyer_session";
const SESSION_DAYS = 30;

export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  const hash = await scrypt(pw, salt, 64);
  return `scrypt:${salt.toString("hex")}:${hash.toString("hex")}`;
}
export async function verifyPassword(pw: string, stored: string) {
  const [, saltHex, hashHex] = stored.split(":");
  if (!saltHex || !hashHex) return false;
  const hash = await scrypt(pw, Buffer.from(saltHex, "hex"), 64);
  return timingSafeEqual(hash, Buffer.from(hashHex, "hex"));
}

async function secret(): Promise<string> {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  // Development fallback: a random secret kept in the database.
  let s = await sysGet<string | null>("authSecret", null);
  if (!s) {
    s = randomBytes(32).toString("hex");
    await sysSet("authSecret", s);
  }
  return s;
}

const b64 = (s: string) => Buffer.from(s).toString("base64url");
const sign = (data: string, key: string) => createHmac("sha256", key).update(data).digest("base64url");

export async function createSessionCookie(userId: number) {
  const payload = b64(JSON.stringify({ uid: userId, exp: Date.now() + SESSION_DAYS * 864e5 }));
  const value = `${payload}.${sign(payload, await secret())}`;
  (await cookies()).set(SESSION_COOKIE, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
}
export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}

async function sessionUid(): Promise<number | null> {
  const raw = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!raw) return null;
  const [payload, sig] = raw.split(".");
  if (!payload || !sig) return null;
  const expected = sign(payload, await secret());
  if (expected.length !== sig.length || !timingSafeEqual(Buffer.from(expected), Buffer.from(sig))) return null;
  try {
    const { uid, exp } = JSON.parse(Buffer.from(payload, "base64url").toString()) as { uid: number; exp: number };
    return exp > Date.now() ? uid : null;
  } catch {
    return null;
  }
}

const tokenHash = (t: string) => createHash("sha256").update(t).digest("hex");

export async function createExtensionToken(userId: number) {
  const token = `apx_${randomBytes(24).toString("base64url")}`;
  await run("INSERT INTO extension_tokens(token_hash, user_id) VALUES(?, ?)", tokenHash(token), userId);
  return token;
}

async function bearerUid(req: Request): Promise<number | null> {
  const h = req.headers.get("authorization") || "";
  const m = h.match(/^Bearer\s+(apx_[\w-]+)$/);
  if (!m) return null;
  const row = await get<{ user_id: number }>("SELECT user_id FROM extension_tokens WHERE token_hash = ?", tokenHash(m[1]));
  if (!row) return null;
  await run("UPDATE extension_tokens SET last_used_at = now() WHERE token_hash = ?", tokenHash(m[1]));
  return row.user_id;
}

export async function currentUserId(req?: Request): Promise<number | null> {
  return (req ? await bearerUid(req) : null) ?? (await sessionUid());
}

type Handler<C> = (req: Request, ctx: C) => Promise<Response>;

/** Wrap an API route: 401 when signed out, otherwise run as that user. */
export function withUser<C = unknown>(handler: Handler<C>): Handler<C> {
  return async (req, ctx) => {
    const id = await currentUserId(req);
    if (!id) return Response.json({ error: "Please sign in." }, { status: 401 });
    const res = await runAs(id, () => handler(req, ctx));
    return req.method === "GET" ? notModified(req, res) : res;
  };
}

/**
 * Pages poll for updates every few seconds. When nothing changed since the last poll, answer "304 Not Modified"
 * with an empty body instead of sending the same JSON again: Vercel's free plan counts every byte sent.
 */
async function notModified(req: Request, res: Response): Promise<Response> {
  if (res.status !== 200 || !(res.headers.get("content-type") || "").includes("application/json")) return res;
  const text = await res.text();
  const etag = `"${createHash("sha1").update(text).digest("base64url").slice(0, 20)}"`;
  const headers = new Headers(res.headers);
  headers.set("etag", etag);
  headers.set("cache-control", "private, no-cache");
  if (req.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });
  return new Response(text, { status: 200, headers });
}

/** Create an account with the default company list and a profile started from what we know. */
export async function createUser(email: string, passwordHash: string, names: { firstName?: string; lastName?: string } = {}): Promise<number> {
  const r = await run("INSERT INTO users(email, password_hash) VALUES(?, ?) RETURNING id", email, passwordHash);
  const id = r.rows[0].id as number;
  await runAs(id, async () => {
    await seedCompaniesIfEmpty();
    await run(
      "INSERT INTO user_kv(user_id, key, value) VALUES(?, 'profile', ?) ON CONFLICT DO NOTHING",
      id,
      JSON.stringify({ email, ...(names.firstName ? { firstName: names.firstName } : {}), ...(names.lastName ? { lastName: names.lastName } : {}) }),
    );
  });
  return id;
}

/** Accounts made with Google/GitHub/Discord have no password; this marker never matches one. */
export const NO_PASSWORD = "oauth-only";
