import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import express from "express";

const port = Number(process.env.PORT || 3030);
const stateFile = process.env.CAMPUS_STATE_FILE || path.join(process.cwd(), "relay-state.json");
const maxFailures = Number(process.env.GATEWAY_MAX_FAILURES || 20);
const failureWindowMs = Number(process.env.GATEWAY_FAILURE_WINDOW_MS || 600000);

function normalizeCode(value) {
	return String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function codeHash(value) {
	return crypto.createHash("sha256").update(normalizeCode(value)).digest("hex");
}

let keys = [];
try {
	const parsed = JSON.parse(process.env.STUDENT_KEYS || "[]");
	if (Array.isArray(parsed)) {
		keys = parsed.filter(
			(entry) => entry && typeof entry.code === "string" && typeof entry.uuid === "string"
		);
	}
} catch {
	console.error("STUDENT_KEYS is not valid JSON");
}

const byCodeHash = new Map(keys.map((entry) => [codeHash(entry.code), entry]));
console.log(`campus-tunnel gateway: ${byCodeHash.size} access codes loaded`);

function findByCode(code) {
	const candidate = Buffer.from(codeHash(code), "hex");
	let match = null;
	for (const [hash, entry] of byCodeHash) {
		const known = Buffer.from(hash, "hex");
		if (candidate.length === known.length && crypto.timingSafeEqual(candidate, known)) {
			match = entry;
		}
	}
	return match;
}

function bearer(req) {
	const header = req.headers.authorization || "";
	if (header.toLowerCase().startsWith("bearer ")) return header.slice(7).trim();
	return "";
}

function clientAddress(req) {
	const cf = req.headers["cf-connecting-ip"];
	if (typeof cf === "string" && cf) return cf;
	const xff = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
	if (xff) return xff;
	return req.socket.remoteAddress || "unknown";
}

// Per-client failure budget. Codes are high entropy, so this is only a
// backstop against scripted guessing and doesn't store any credentials.
const failures = new Map();

function isLimited(address) {
	const record = failures.get(address);
	if (!record) return false;
	if (Date.now() > record.resetAt) {
		failures.delete(address);
		return false;
	}
	return record.count >= maxFailures;
}

function noteFailure(address) {
	const record = failures.get(address);
	if (!record || Date.now() > record.resetAt) {
		failures.set(address, { count: 1, resetAt: Date.now() + failureWindowMs });
		return;
	}
	record.count += 1;
}

function readRelayState() {
	try {
		const state = JSON.parse(fs.readFileSync(stateFile, "utf8"));
		if (
			typeof state.host === "string" &&
			state.host.endsWith(".trycloudflare.com") &&
			typeof state.path === "string" &&
			state.path.startsWith("/")
		) {
			return state;
		}
	} catch {}
	return null;
}

const app = express();
app.disable("x-powered-by");

app.use((req, res, next) => {
	res.setHeader("Cache-Control", "no-store");
	res.setHeader("X-Content-Type-Options", "nosniff");
	res.setHeader("Access-Control-Allow-Origin", "*");
	res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
	res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
	if (req.method === "OPTIONS") return res.status(204).end();
	next();
});

app.use(express.json({ limit: "2kb" }));

app.get("/healthz", (_req, res) => {
	res.json({ ok: true, service: "campus-tunnel-gateway" });
});

function configHandler(req, res) {
	const fromBody = req.body && typeof req.body.code === "string" ? req.body.code : "";
	const code = fromBody || bearer(req);
	if (!normalizeCode(code)) {
		return res.status(400).json({ error: "code_required" });
	}

	const address = clientAddress(req);
	if (isLimited(address)) {
		return res.status(429).json({ error: "too_many_attempts" });
	}

	const entry = findByCode(code);
	if (!entry) {
		noteFailure(address);
		return res.status(401).json({ error: "invalid_code" });
	}

	const state = readRelayState();
	if (!state) {
		return res.status(503).json({ error: "relay_starting" });
	}

	failures.delete(address);
	return res.json({
		host: state.host,
		port: 443,
		uuid: entry.uuid,
		path: state.path,
		updatedAt: state.updatedAt || null,
		runId: state.runId || null,
	});
}

app.post("/api/config", configHandler);
app.get("/api/config", configHandler);

app.use((req, res) => {
	res.status(404).json({ error: "not_found" });
});

app.use((err, _req, res, _next) => {
	if (err && (err.type === "entity.too.large" || err instanceof SyntaxError)) {
		return res.status(400).json({ error: "bad_request" });
	}
	console.error("gateway request error");
	return res.status(500).json({ error: "internal_error" });
});

app.listen(port, "127.0.0.1", () => {
	console.log(`campus-tunnel gateway listening on http://127.0.0.1:${port}`);
});
