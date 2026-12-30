import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		name: "calculadora-pwa",
		compatibilityDate: "2026-12-17",
		entrypoint,
		assets: { runWorkerFirst: ["/api/*"] },
		// Access protects the whole Worker. Turn this off before removing the Access application.
		workersDev: true,
		previewUrls: false,
		observability: { enabled: true },
		env: {
			DB: bindings.d1({ name: "calculadora-pwa", id: "5b32a7fa-a23e-4ccf-b884-01a09030e408" }),
			TEAM_DOMAIN: bindings.text("https://smartco-mx.cloudflareaccess.com"),
			// The "aud" tag of the Access application that protects this Worker.
			ACCESS_AUD: bindings.text("1c6b78bfef35ce4e1c5edab334c83832bdf32c9732c02e899422f3536b5359ed"),
		},
	},
});
