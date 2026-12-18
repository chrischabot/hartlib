// Media over HTTP: files coming in, one per request, and files and pictures going out.
import { attach } from "./attachments";
import { chapterAt } from "./books";
import { type Env, isBusy, json, type Lane, laneNamed, need, nextId, Refusal } from "./core";
import { isPlainText, PDF } from "./file-types";
import { type About, getMedia, keepMedia, linkOpens, type MediaRow, opensTo } from "./media";
import { type PictureSize, picture } from "./pictures";
import { now } from "./text";

/** Cloudflare refuses a request over 100 MB before the Worker sees it. */
const LIMIT = 95_000_000;
const HOUR = 3600_000;

/** What an upload address was opened for. Kept in uploads.pending, where capture keeps what a source was described as. */
interface Intake {
	media: About & { book?: string; chapter?: string; caption?: string };
}

/** Opens an address an agent can send files to without a key. What is said here is said of every file sent. */
export async function openUpload(env: Env, lane: Lane, about: Intake["media"]): Promise<string> {
	need(lane, "researcher", "owner");
	if (about.book) await chapterAt(env, about.book, about.chapter ?? "");
	const token = (crypto.randomUUID() + crypto.randomUUID()).replaceAll("-", "");
	await env.DB.prepare("INSERT INTO uploads (id, token, lane, created, pending) VALUES (?, ?, ?, ?, ?)")
		.bind(await nextId(env, "U"), token, lane.name, now(), JSON.stringify({ media: about } satisfies Intake))
		.run();
	const address = `${env.ORIGIN}/upload/${token}/`;
	return [
		"Send any number of files here for an hour, up to 95 MB each, a few at a time. curl puts the file's name after the last slash.",
		`  curl -sS --retry 5 -T FILE "${address}"`,
		`  for f in FOLDER/*; do curl -sS --retry 5 -T "$f" "${address}"; done`,
		"What you already know of one file goes with it, after its name: title, describe, tags (separated by commas), collection, book, chapter and caption.",
		`  curl -sS --retry 5 -T oven.png "${address}oven.png?title=Bread%20oven&describe=A%20brick%20oven%20at%20dawn&tags=oven,dawn"`,
		"Each reply gives the file's id and the SHA-256 of what arrived: compare that with shasum -a 256, and there is no need to fetch the file back. A file the library already holds keeps the id it has.",
		"Search finds a picture only by what is said about it. Read the id of each one sent without a description to look at it, then describe them with media, action update: items takes 50 at once.",
	].join("\n");
}

const text = (body: string, status: number): Response =>
	new Response(`${body}\n`, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

/** Streams the file into the bucket while taking its fingerprint, so its size never has to fit in memory. */
async function store(request: Request, env: Env): Promise<{ blob_key: string; sha256: string; size: number } | Response> {
	const size = Number(request.headers.get("Content-Length"));
	if (!request.body || !size) return text("The file is empty, or was sent without its length.", 400);
	if (size > LIMIT) return text("The file is larger than 95 MB. Send a smaller version, or the part that matters.", 413);
	const blob_key = `media/${crypto.randomUUID()}`;
	// The browser types this project also uses describe a crypto without the Workers' own stream.
	const digest = new (crypto as unknown as { DigestStream: typeof DigestStream }).DigestStream("SHA-256");
	const [kept, read] = request.body.tee();
	try {
		await Promise.all([env.BLOBS.put(blob_key, kept.pipeThrough(new FixedLengthStream(size))), read.pipeTo(digest)]);
	} catch (error) {
		console.error("media upload", error);
		await env.BLOBS.delete(blob_key);
		return text("The file did not arrive whole. Send it again.", 400);
	}
	const sha256 = [...new Uint8Array(await digest.digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
	return { blob_key, sha256, size };
}

async function receive(
	request: Request,
	env: Env,
	ctx: ExecutionContext,
	lane: Lane,
	name: string,
	about: Intake["media"],
): Promise<{ row: MediaRow; held: boolean; said: string } | Response> {
	try {
		// Everything that can be refused is, before the file is read.
		need(lane, "researcher", "owner");
		const page = about.book ? await chapterAt(env, about.book, about.chapter ?? "") : undefined;
		const stored = await store(request, env);
		if (stored instanceof Response) return stored;
		const kept = await keepMedia(env, lane, { ...stored, name, type: request.headers.get("Content-Type") }, about, ctx);
		if (!about.book) return kept;
		const attached = await attach(env, lane, { ids: [kept.row.id], book: about.book, chapter: about.chapter ?? "", caption: about.caption }, page);
		return { ...kept, said: `${kept.said}; ${attached}` };
	} catch (error) {
		if (error instanceof Refusal) return text(`REFUSED: ${error.message}.`, 422);
		throw error;
	}
}

/** Only a file name: no folders, no control characters. */
const fileName = (name: string): string =>
	(name.split(/[\\/]/).at(-1) ?? "")
		.replace(/\p{Cc}/gu, "")
		.trim()
		.slice(-200);

/** A fault while a file is on its way is answered in words, because whoever sent it has to know whether to send it again. */
export async function mediaRoutes(...args: Parameters<typeof route>): Promise<Response | null> {
	try {
		return await route(...args);
	} catch (error) {
		console.error("media", error);
		const busy = isBusy(error);
		const reply = text(
			`${busy ? "The library is busy." : "The library could not finish this."} Send it again${busy ? " in a few seconds" : ""}: a file that did arrive is not doubled, and what was left undone is completed.`,
			busy ? 503 : 500,
		);
		if (busy) reply.headers.set("Retry-After", "3");
		return reply;
	}
}

/** What an address says of the file sent to it. */
function saidOf(url: URL): Intake["media"] {
	const said = (key: string): string | undefined => url.searchParams.get(key) || undefined;
	return {
		title: said("title"),
		describe: said("describe"),
		collection: said("collection"),
		tags: said("tags")?.split(","),
		book: said("book"),
		chapter: said("chapter"),
		caption: said("caption"),
	};
}

async function route(request: Request, env: Env, ctx: ExecutionContext, url: URL, laneOf: () => Promise<Lane | null>): Promise<Response | null> {
	const sending = request.method === "PUT" || request.method === "POST";

	// An address opened by the media tool. It takes any number of files for an hour, each under its own name.
	const opened = url.pathname.match(/^\/upload\/([a-f0-9]{64})\/(.+)$/);
	if (opened) {
		if (!sending) return text("Send each file with PUT, its name at the end of the address.", 405);
		const row = await env.DB.prepare("SELECT lane, created, pending FROM uploads WHERE token = ?")
			.bind(opened[1])
			.first<{ lane: string; created: string; pending: string }>();
		const intake = json<Partial<Intake>>(row?.pending, {}).media;
		const lane = row && intake && Date.parse(row.created) > Date.now() - HOUR ? await laneNamed(env, row.lane, false) : null;
		if (!lane || !intake) return text("This upload address is unknown or older than an hour. Ask media for a new one, with action upload.", 404);
		let name: string;
		try {
			name = fileName(decodeURIComponent(opened[2]!));
		} catch {
			return text("The file's name is not written as an address allows.", 400);
		}
		if (!name) return text("Put the file's name at the end of the address.", 400);
		// What is said of one file stands before what was said of them all, and its tags beside theirs.
		const own = Object.fromEntries(Object.entries(saidOf(url)).filter(([, value]) => value !== undefined)) as Intake["media"];
		const result = await receive(request, env, ctx, lane, name, { ...intake, ...own, tags: [...(intake.tags ?? []), ...(own.tags ?? [])] });
		return result instanceof Response ? result : text(`${result.said}; sha256 ${result.row.sha256}`, result.held ? 200 : 201);
	}

	// The reading room and the owner's script send a file with what is known about it in the address.
	if (url.pathname === "/media" && sending) {
		const origin = request.headers.get("Origin");
		if (origin && origin !== env.ORIGIN && origin !== url.origin) return text("Another site cannot add files.", 403);
		const lane = await laneOf();
		if (!lane) return text("A researcher's key is needed.", 401);
		const name = fileName(url.searchParams.get("name") ?? "");
		if (!name) return text("name is needed: the file's own name.", 400);
		const result = await receive(request, env, ctx, lane, name, saidOf(url));
		return result instanceof Response
			? result
			: Response.json({ id: result.row.id, held: result.held, sha256: result.row.sha256, said: result.said }, { status: result.held ? 200 : 201 });
	}

	const wanted = url.pathname.match(/^\/media\/(M\d{4,})\/(file|small|large)$/);
	if (!wanted) return null;
	if (request.method !== "GET" && request.method !== "HEAD") return text("Only reading is done here.", 405);
	const [, id, form] = wanted as unknown as [string, string, "file" | PictureSize];
	const linked = form === "file" && url.searchParams.has("key");
	const lane = linked ? null : await laneOf();
	if (linked ? !(await linkOpens(env, id, url.searchParams)) : !lane)
		return text(linked ? "This link has expired. Read the item again for a new one." : "A lane key is needed.", 401);
	const row = await getMedia(env, id);
	if (!row) return text("There is no such item.", 404);
	if (lane && !opensTo(lane, row)) return text("A researcher added this document. A reader's key is given its description only.", 403);
	return form === "file" ? file(request, env, row, url.searchParams.has("download")) : shown(env, row, form);
}

const HEADERS = {
	"X-Content-Type-Options": "nosniff",
	// What an id names never changes; a week limits how long a deleted item stays in a browser.
	"Cache-Control": "private, max-age=604800",
	// A file may carry markup and scripts of its own, a drawing in SVG above all. It is shown, never run.
	"Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:; media-src 'self'; sandbox",
};

async function shown(env: Env, row: MediaRow, size: PictureSize): Promise<Response> {
	const found = await picture(env, row, size);
	if (!found) return text("There is no picture of this item to show.", 404);
	return new Response(found.body, { headers: { ...HEADERS, "Content-Type": found.type } });
}

async function file(request: Request, env: Env, row: MediaRow, download: boolean): Promise<Response> {
	const headers = new Headers(HEADERS);
	const inText = isPlainText(row.type);
	const opens = inText || row.type === PDF || ["image", "video", "audio"].includes(row.kind);
	// A page is shown as its source, so that a browser never runs it.
	headers.set("Content-Type", inText ? "text/plain; charset=utf-8" : row.type);
	// The browser's own PDF reader does not start inside a sandbox, and gives a document's scripts no reach outside it.
	if (row.type === PDF) headers.delete("Content-Security-Policy");
	headers.set(
		"Content-Disposition",
		`${opens && !download ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(row.name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}`,
	);
	headers.set("Accept-Ranges", "bytes");

	// A player asks for a recording piece by piece, and Safari plays nothing that cannot be asked for so.
	const range = request.headers.get("Range")?.match(/^bytes=(\d*)-(\d*)$/);
	let start = 0;
	let end = row.size - 1;
	if (range && (range[1] || range[2])) {
		if (range[1]) {
			start = Number(range[1]);
			if (range[2]) end = Math.min(end, Number(range[2]));
		} else start = Math.max(0, row.size - Number(range[2]));
		if (start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${row.size}` } });
		headers.set("Content-Range", `bytes ${start}-${end}/${row.size}`);
	}
	const length = end - start + 1;
	headers.set("Content-Length", String(length));
	const status = headers.has("Content-Range") ? 206 : 200;
	if (request.method === "HEAD") return new Response(null, { status, headers });
	const object = await env.BLOBS.get(row.blob_key, { range: { offset: start, length } });
	if (!object) return text("The file is missing from storage.", 404);
	return new Response(object.body, { status, headers });
}
