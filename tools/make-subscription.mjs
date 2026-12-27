import fs from "node:fs";

const root = new URL("../", import.meta.url);
const relay = JSON.parse(fs.readFileSync(new URL("docs/relay.json", root), "utf8"));
const host = relay.host;
const uri = `vless://${relay.uuid}@${host}:443?encryption=none&security=tls&sni=${host}&type=ws&host=${host}&path=${encodeURIComponent(relay.path)}#Campus-Tunnel`;

fs.writeFileSync(new URL("docs/vless.txt", root), uri + "\n");
fs.writeFileSync(
	new URL("docs/sub.txt", root),
	Buffer.from(uri + "\n").toString("base64") + "\n"
);
console.log("wrote mobile subscription for " + host);
