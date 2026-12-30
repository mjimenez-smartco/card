import { env } from "cloudflare:workers";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import migration from "../migrations/0001_calculations.sql?raw";
import { accessEmail } from "../src/access.ts";
import { handleApi } from "../src/api.ts";

const ORIGIN = "https://calc.example";
const ANA = "ana@smartco.mx";

function call(method: string, path: string, email = ANA, body?: unknown, origin = ORIGIN) {
	const init: RequestInit = { method, headers: { Origin: origin } };
	if (body !== undefined) {
		init.body = JSON.stringify(body);
	}
	return handleApi(new Request(ORIGIN + path, init), env.DB, email);
}

describe("history", () => {
	beforeEach(async () => {
		await env.DB.prepare("DROP TABLE IF EXISTS calculations").run();
		await env.DB.prepare(migration).run();
	});

	it("saves a calculation with its own result and shares it", async () => {
		const saved = await call("POST", "/api/history", ANA, {
			expression: "2+3*4",
			result: 99,
			note: " caja ",
		});
		expect(saved.status).toBe(201);
		const list = await call("GET", "/api/history", "beto@smartco.mx");
		expect(await list.json()).toMatchObject({
			email: "beto@smartco.mx",
			items: [{ expression: "2+3*4", result: 14, note: "caja", author: ANA }],
		});
	});

	it("rejects bad input and other origins", async () => {
		expect((await call("POST", "/api/history", ANA, { expression: "1/0" })).status).toBe(400);
		expect(
			(await call("POST", "/api/history", ANA, { expression: "1+1", note: "x".repeat(81) })).status,
		).toBe(400);
		expect((await call("POST", "/api/history", ANA, null)).status).toBe(400);
		expect(
			(await call("POST", "/api/history", ANA, { expression: "1+1" }, "https://evil.example"))
				.status,
		).toBe(403);
	});

	it("only lets the author delete", async () => {
		await call("POST", "/api/history", ANA, { expression: "1+1" });
		expect((await call("DELETE", "/api/history/1", "beto@smartco.mx")).status).toBe(404);
		expect((await call("DELETE", "/api/history/1")).status).toBe(200);
	});
});

describe("accessEmail", () => {
	const TEAM = "https://team.example";

	it("accepts only a token signed for this team and app", async () => {
		const { publicKey, privateKey } = await generateKeyPair("RS256");
		const keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(publicKey)), alg: "RS256" }] });
		const sign = (audience: string, issuer = TEAM, expires = "1h") =>
			new SignJWT({ email: "Ana@SmartCo.mx" })
				.setProtectedHeader({ alg: "RS256" })
				.setAudience(audience)
				.setIssuer(issuer)
				.setExpirationTime(expires)
				.sign(privateKey);
		const check = (token?: string) =>
			accessEmail(
				new Request(ORIGIN, { headers: token ? { "cf-access-jwt-assertion": token } : {} }),
				TEAM,
				"app",
				keys,
			);
		expect(await check(await sign("app"))).toBe(ANA);
		expect(await check(await sign("other"))).toBeUndefined();
		expect(await check(await sign("app", "https://evil.example"))).toBeUndefined();
		expect(await check(await sign("app", TEAM, "-1h"))).toBeUndefined();
		expect(await check("x.y.z")).toBeUndefined();
		expect(await check()).toBeUndefined();
	});
});
