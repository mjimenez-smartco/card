// Cloudflare Access must see every page load, so this worker never touches navigations,
// the API or Access's own URLs. It only caches Vite's content-hashed files in /assets/.
const CACHE = "assets-v1";

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
			.then(() => self.clients.claim()),
	);
});

self.addEventListener("fetch", (event) => {
	const { request } = event;
	if (request.mode === "navigate" || request.method !== "GET") {
		return;
	}
	const url = new URL(request.url);
	if (url.origin !== self.location.origin || !url.pathname.startsWith("/assets/")) {
		return;
	}
	event.respondWith(fromCache(request));
});

async function fromCache(request) {
	const cache = await caches.open(CACHE);
	const hit = await cache.match(request);
	if (hit) {
		return hit;
	}
	const response = await fetch(request);
	// An expired session redirects to the Access login page; never store that.
	if (response.ok && !response.redirected && response.type === "basic") {
		await cache.put(request, response.clone());
	}
	return response;
}
