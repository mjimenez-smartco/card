import { evaluate } from "./calc.ts";

const LIMIT = 50;

function json(body: unknown, status = 200): Response {
	return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function handleApi(
	request: Request,
	db: D1Database,
	email: string,
): Promise<Response> {
	const url = new URL(request.url);
	if (request.method !== "GET" && request.headers.get("Origin") !== url.origin) {
		return json({ error: "Origen no permitido" }, 403);
	}

	if (url.pathname === "/api/history" && request.method === "GET") {
		const { results } = await db
			.prepare(
				"SELECT id, expression, result, note, author, created_at AS createdAt FROM calculations ORDER BY id DESC LIMIT ?",
			)
			.bind(LIMIT)
			.all();
		return json({ email, items: results });
	}

	if (url.pathname === "/api/history" && request.method === "POST") {
		const body: unknown = await request.json().catch(() => undefined);
		const { expression, note = "" } = (body ?? {}) as { expression?: unknown; note?: unknown };
		if (typeof expression !== "string" || expression.length > 200) {
			return json({ error: "Operación no válida" }, 400);
		}
		if (typeof note !== "string" || note.length > 80) {
			return json({ error: "Nota no válida" }, 400);
		}
		// The result is always computed here, so nobody can save a wrong one.
		const result = evaluate(expression);
		if (result === undefined) {
			return json({ error: "Operación no válida" }, 400);
		}
		await db
			.prepare("INSERT INTO calculations (expression, result, note, author) VALUES (?, ?, ?, ?)")
			.bind(expression, result, note.trim(), email)
			.run();
		return json({ result }, 201);
	}

	const id = /^\/api\/history\/(\d+)$/.exec(url.pathname)?.[1];
	if (id && request.method === "DELETE") {
		const { meta } = await db
			.prepare("DELETE FROM calculations WHERE id = ? AND author = ?")
			.bind(Number(id), email)
			.run();
		return meta.changes > 0 ? json({ ok: true }) : json({ error: "No encontrado" }, 404);
	}

	return json({ error: "No encontrado" }, 404);
}
