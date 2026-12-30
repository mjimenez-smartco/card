import type { JWTVerifyGetKey } from "jose";
import { createRemoteJWKSet, jwtVerify } from "jose";

let keys: JWTVerifyGetKey | undefined;

/** Returns the signed-in email, or undefined when Access did not authenticate the request. */
export async function accessEmail(
	request: Request,
	teamDomain: string,
	audience: string,
	keySet?: JWTVerifyGetKey,
): Promise<string | undefined> {
	const token = request.headers.get("cf-access-jwt-assertion");
	if (!token || !teamDomain || !audience) {
		return undefined;
	}
	keys ??= createRemoteJWKSet(new URL(`${teamDomain}/cdn-cgi/access/certs`));
	try {
		const { payload } = await jwtVerify(token, keySet ?? keys, { issuer: teamDomain, audience });
		return typeof payload["email"] === "string" ? payload["email"].toLowerCase() : undefined;
	} catch (error) {
		console.warn("Access token rejected", error instanceof Error ? error.message : "unknown");
		return undefined;
	}
}
