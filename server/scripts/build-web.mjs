// Builds the reading room's browser side into public/: the client script and fonts under content-hashed
// names, icons and the manifest. Writes src/reader/assets.gen.ts, which tells the Worker those names and
// carries the minified stylesheet that every page inlines.
//   node scripts/build-web.mjs           build once
//   node scripts/build-web.mjs --watch   rebuild when web/ changes
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, rmSync, watch, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const web = join(root, "web");
const out = join(root, "public");
const assets = join(out, "assets");

const hash = (bytes) => createHash("sha256").update(bytes).digest("hex").slice(0, 10);

/** Copies a file to public/assets under a name carrying its hash, and returns its address. */
function hashed(source, base, ext) {
	const bytes = readFileSync(source);
	const name = `${base}-${hash(bytes)}.${ext}`;
	writeFileSync(join(assets, name), bytes);
	return `/assets/${name}`;
}

async function build() {
	const started = Date.now();
	rmSync(assets, { recursive: true, force: true });
	mkdirSync(assets, { recursive: true });
	mkdirSync(join(out, "icons"), { recursive: true });

	const font = hashed(join(web, "fonts/geist.woff2"), "geist", "woff2");
	const mono = hashed(join(web, "fonts/geist-mono.woff2"), "geist-mono", "woff2");
	for (const file of ["icon.svg", "icon-192.png", "icon-512.png", "touch-icon.png"]) copyFileSync(join(web, "static", file), join(out, "icons", file));
	// Asked for by name by browsers and by the clients that show a server's icon.
	copyFileSync(join(web, "static/icon-192.png"), join(out, "favicon.ico"));
	copyFileSync(join(web, "static/manifest.webmanifest"), join(out, "manifest.webmanifest"));
	writeFileSync(
		join(out, "_headers"),
		[
			"/assets/*",
			"  Cache-Control: public, max-age=31536000, immutable",
			"  X-Content-Type-Options: nosniff",
			"/icons/*",
			"  Cache-Control: public, max-age=86400",
			"",
		].join("\n"),
	);

	const result = await esbuild.build({
		entryPoints: [join(web, "client.tsx")],
		bundle: true,
		format: "esm",
		target: ["es2022", "safari16"],
		minify: true,
		legalComments: "none",
		jsx: "automatic",
		define: { "process.env.NODE_ENV": '"production"' },
		write: false,
		metafile: true,
		logLevel: "warning",
	});
	const js = result.outputFiles[0].contents;
	const script = `/assets/app-${hash(js)}.js`;
	writeFileSync(join(out, script), js);
	writeFileSync(join(root, ".web-meta.json"), JSON.stringify(result.metafile));

	const css = (
		await esbuild.transform(readFileSync(join(web, "styles.css"), "utf8").replace("__GEIST__", font).replace("__GEIST_MONO__", mono), {
			loader: "css",
			minify: true,
			target: ["safari16", "chrome110", "firefox115"],
		})
	).code.trim();

	writeFileSync(
		join(root, "src/reader/assets.gen.ts"),
		[
			"// Written by scripts/build-web.mjs. Do not edit.",
			`export const SCRIPT = ${JSON.stringify(script)};`,
			`export const FONT = ${JSON.stringify(font)};`,
			`export const ICON = "/icons/icon.svg";`,
			// Changes whenever the Markdown renderer or the data it shapes changes, so cached book responses are not reused.
			`export const RENDER = ${JSON.stringify(hash(["markdown", "data", "media"].map((name) => readFileSync(join(root, `src/reader/${name}.ts`))).join("")))};`,
			`export const CSS = ${JSON.stringify(css)};`,
			"",
		].join("\n"),
	);
	const gz = (await import("node:zlib")).gzipSync(js).length;
	console.log(
		`web: ${script} ${(js.length / 1024).toFixed(1)} KB (${(gz / 1024).toFixed(1)} KB gzip), css ${(css.length / 1024).toFixed(1)} KB, ${Date.now() - started} ms`,
	);
}

await build();
if (process.argv.includes("--watch")) {
	let timer;
	watch(web, { recursive: true }, () => {
		clearTimeout(timer);
		timer = setTimeout(() => build().catch((error) => console.error(error.message)), 80);
	});
	console.log("web: watching");
}
