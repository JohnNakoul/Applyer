import { connection } from "next/server";

/** Mark a route handler dynamic (Cache Components would otherwise try to prerender it). */
export async function dynamic() {
  await connection();
}

export const json = (data: unknown, status = 200) => Response.json(data, { status });
export const bad = (message: string, status = 400) => Response.json({ error: message }, { status });

export async function body<T>(req: Request): Promise<T> {
  return (await req.json()) as T;
}
