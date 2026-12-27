import fs from "node:fs";
import QRCode from "qrcode";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const uri = fs.readFileSync(new URL("docs/vless.txt", root), "utf8").trim();
const svg = await QRCode.toString(uri, {
	type: "svg",
	errorCorrectionLevel: "M",
	margin: 2,
	width: 480,
});

fs.writeFileSync(fileURLToPath(new URL("docs/qr.svg", root)), svg + "\n");
console.log("wrote docs/qr.svg");
