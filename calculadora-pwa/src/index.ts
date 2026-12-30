import { env } from "cloudflare:workers";
import { accessEmail } from "./access.ts";
import { handleApi } from "./api.ts";

export default {
	async fetch(request): Promise<Response> {
		// Access does not run in `cf dev`. Vite removes this branch from production builds.
		const email = import.meta.env.DEV
			? "dev@smartco.mx"
			: await accessEmail(request, env.TEAM_DOMAIN, env.ACCESS_AUD);
		if (!email) {
			return Response.json({ error: "Inicia sesión" }, { status: 401 });
		}
		return handleApi(request, env.DB, email);
	},
} satisfies ExportedHandler;
