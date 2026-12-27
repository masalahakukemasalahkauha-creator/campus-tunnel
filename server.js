import http from "node:http";
import express from "express";
import { bootstrap } from "@mercuryworkshop/proxy-bootstrap";
import { server as wisp, logging } from "@mercuryworkshop/wisp-js/server";

logging.set_level(logging.WARN);

// This Wisp endpoint exists to carry ordinary web traffic from Scramjet.
// Keep it narrow: no UDP, no raw ports, no direct IP connections.
wisp.options.allow_udp_streams = false;
wisp.options.port_whitelist = [80, 443];
wisp.options.allow_direct_ip = false;
wisp.options.allow_private_ips = false;
wisp.options.allow_loopback_ips = false;
// wisp-js 0.4.1 iterates its plain-object streams map with for..of when a
// per-host limit is set, which throws an unhandled rejection and kills Node.
wisp.options.stream_limit_per_host = -1;
wisp.options.stream_limit_total = 1024;

// proxy-bootstrap@0.0.5 auto-selects the newest package for each major
// version, which today resolves to prerelease builds. Filter registry
// metadata to stable releases so the bootstrap stays on the 2.1.0 line.
const nativeFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
	const url =
		typeof input === "string"
			? input
			: input instanceof URL
				? input.href
				: input.url;
	const parsed = new URL(url);
	if (
		parsed.origin === "https://registry.npmjs.org" &&
		/^\/@mercuryworkshop\/[^/]+\/?$/.test(parsed.pathname)
	) {
		const res = await nativeFetch(input, init);
		if (!res.ok) return res;
		const meta = await res.json();
		let dropped = 0;
		for (const version of Object.keys(meta.versions ?? {})) {
			if (version.includes("-")) {
				delete meta.versions[version];
				dropped++;
			}
		}
		console.log(
			`[bootstrap] ${parsed.pathname}: stable only (dropped ${dropped} prereleases)`
		);
		return new Response(JSON.stringify(meta), {
			status: 200,
			headers: { "content-type": "application/json" },
		});
	}
	return nativeFetch(input, init);
};

const port = Number(process.env.PORT || 3030);
const { routeRequest } = await bootstrap();
const app = express();
app.disable("x-powered-by");

app.get("/healthz", (_req, res) => {
	res.status(200).json({ ok: true, service: "campus-tunnel" });
});

app.use((req, res, next) => {
	if (routeRequest(req, res)) return;
	next();
});
app.use(express.static("public"));

const server = http.createServer(app);

server.on("upgrade", (req, socket, head) => {
	if (!req.url || !req.url.startsWith("/wisp/")) {
		socket.destroy();
		return;
	}
	wisp.routeRequest(req, socket, head);
});

server.listen(port, "127.0.0.1", () => {
	console.log(`campus-tunnel listening on http://127.0.0.1:${port}`);
});
