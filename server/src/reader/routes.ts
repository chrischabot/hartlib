// The reading room's routes: signing in and out, the app's pages, and the small JSON API the app calls.
// Everything except signing in needs a signed-in reader.
import { parseRoute } from "../../web/route";
import type { Boot } from "../../web/types";
import { attach, detach } from "../attachments";
import { type Env, Refusal } from "../core";
import { deleteMedia, updateMedia } from "../media";
import { RENDER } from "./assets.gen";
import { googleConfigured, googleFinish, googleStart, keySignIn, linkSignIn, type Reader, readerOf, safeNext, signOut } from "./auth";
import { chapterHtml, excerpt, facts, latest, loadBook, mark, marksFor, search, shelves } from "./data";
import { attachments, mediaDetail, mediaPage } from "./media";
import { appPage, signInPage } from "./page";

const json = (value: unknown, init: ResponseInit & { cache?: string } = {}): Response =>
	new Response(JSON.stringify(value), {
		status: init.status ?? 200,
		headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": init.cache ?? "private, no-store", "X-Content-Type-Options": "nosniff" },
	});

/** A request from the app itself, not from a page on another site. */
const sameOrigin = (request: Request, env: Env): boolean => {
	const origin = request.headers.get("Origin");
	return !origin || origin === env.ORIGIN || origin === new URL(request.url).origin;
};

export async function reader(request: Request, env: Env, url: URL, ctx: ExecutionContext): Promise<Response | null> {
	const path = url.pathname;

	if (path === "/signin") {
		const next = safeNext(url.searchParams.get("next"));
		if (request.method === "POST" && !googleConfigured(env)) {
			const result = await keySignIn(env, request);
			return result instanceof Response ? result : signInPage({ next, google: false, problem: result.problem, status: 401 });
		}
		if (await readerOf(env, request)) return Response.redirect(new URL(next, url).toString(), 303);
		return signInPage({ next, google: googleConfigured(env) });
	}
	if (path === "/auth/google") {
		if (!googleConfigured(env)) return Response.redirect(new URL("/signin", url).toString(), 303);
		return googleStart(env, url);
	}
	if (path === "/auth/google/callback") {
		if (!googleConfigured(env)) return Response.redirect(new URL("/signin", url).toString(), 303);
		const result = await googleFinish(env, request, url);
		return result instanceof Response ? result : signInPage({ next: "/", google: true, problem: result.problem, status: 403 });
	}
	if (path === "/signout") return signOut(env);
	const link = path.match(/^\/auth\/link\/([A-Za-z0-9_-]{32,})$/);
	if (link) {
		const result = await linkSignIn(env, link[1]!);
		return result instanceof Response ? result : signInPage({ next: "/", google: googleConfigured(env), problem: result.problem, status: 403 });
	}

	// Addresses from the reading room this one replaced.
	const old = path.match(/^\/book\/(B\d{4,})$/);
	if (old) return Response.redirect(new URL(`/b/${old[1]}`, url).toString(), 301);
	if (/^\/(facts|sources|compare|requests|history|about|logout|login)$|^\/(fact|source|inquiry|request)\/[A-Z]\d{4,}$/.test(path))
		return Response.redirect(new URL("/", url).toString(), 302);

	const api = path.startsWith("/api/");
	const route = api ? null : parseRoute(path, url.search);
	if (!api && !route) return null;

	const who = await readerOf(env, request);
	if (!who) {
		if (api) return json({ error: "signed out" }, { status: 401 });
		return Response.redirect(new URL(`/signin?next=${encodeURIComponent(path + url.search)}`, url).toString(), 303);
	}
	if (api) {
		try {
			return (await mediaApi(request, env, url, who, ctx)) ?? (await apiRoute(request, env, url, who));
		} catch (error) {
			// The library's own words for what is wrong, which the page shows as they are.
			if (error instanceof Refusal) return json({ error: error.message }, { status: 422 });
			throw error;
		}
	}
	return page(env, who, route!);
}

async function page(env: Env, who: Reader, route: NonNullable<ReturnType<typeof parseRoute>>): Promise<Response> {
	const shelved = shelves(env, who.email);
	// A reader's first visit is given its marks with the shelves, so the marks of a book are read after them.
	const read = route.book ? shelved.then(() => marksFor(env, who.email, route.book!)) : undefined;
	const onPage = route.book ? attachments(env, route.book) : undefined;
	// Asked for early, and not used when the page turns out to be another.
	for (const early of [read, onPage]) early?.catch(() => undefined);
	const [list, book] = await Promise.all([shelved, route.book ? loadBook(env, route.book, undefined, route.chapter) : null]);
	if (route.book && !book) return Response.redirect(`${env.ORIGIN}/`, 302);
	// A book folded into another opens as that book.
	if (book && book.id !== route.book) return Response.redirect(`${env.ORIGIN}/b/${book.id}`, 302);
	const boot: Boot = {
		reader: who.email,
		scope: who.lane.scope,
		today: new Date().toISOString().slice(0, 10),
		render: RENDER,
		shelves: list,
		route,
	};
	const looking =
		route.list.kind === "media" ? { q: route.list.q, collection: route.list.in, kind: route.list.type, tag: route.list.tag, by: route.list.by } : null;
	const [items, marks, hits, attached, media, item] = await Promise.all([
		route.list.kind === "latest" ? latest(env, who.email) : Promise.resolve(undefined),
		read,
		route.list.kind === "search" && route.list.q ? search(env, route.list.q) : Promise.resolve(undefined),
		onPage,
		looking
			? mediaPage(env, looking).catch(() => undefined)
			: route.list.kind === "search" && route.list.q
				? mediaPage(env, { q: route.list.q, limit: 12 }, true)
				: Promise.resolve(undefined),
		route.media ? mediaDetail(env, who.lane, route.media) : Promise.resolve(undefined),
	]);
	if (item === null) return Response.redirect(`${env.ORIGIN}/media`, 302);
	if (items) boot.latest = items;
	if (hits) boot.hits = hits;
	if (attached) boot.attached = attached;
	if (media) boot.media = media;
	if (item) boot.item = item;
	let title = item ? `${item.title} · Hartlib` : route.list.kind === "media" ? "Media · Hartlib" : "Hartlib";
	if (book) {
		const open = book.chapters.find((c) => c.key === route.chapter) ?? (route.chapter ? undefined : book.chapters[0]);
		boot.book = book;
		boot.marks = marks;
		title = route.chapter && open ? `${open.title} · Hartlib` : `${book.title} · Hartlib`;
	}
	return appPage(boot, title);
}

async function mediaApi(request: Request, env: Env, url: URL, who: Reader, ctx: ExecutionContext): Promise<Response | null> {
	const path = url.pathname;
	if (request.method !== "GET" && !sameOrigin(request, env)) return json({ error: "cross-site request" }, { status: 403 });
	const said = (name: string): string => (url.searchParams.get(name) ?? "").trim().slice(0, 200);

	const attached = path.match(/^\/api\/attached\/(B\d{4,})$/);
	if (attached) return json(await attachments(env, attached[1]!));
	if (path === "/api/media" && request.method === "GET")
		return json(
			await mediaPage(
				env,
				{
					q: said("q"),
					collection: said("in"),
					kind: said("type"),
					tag: said("tag"),
					by: said("by"),
					offset: Number(said("from")) || 0,
					...(Number(said("limit")) > 0 ? { limit: Number(said("limit")) } : {}),
				},
				url.searchParams.has("strip"),
			),
		);
	if ((path === "/api/attach" || path === "/api/detach") && request.method === "POST") {
		const body = (await request.json().catch(() => ({}))) as { media?: string; book?: string; chapter?: string };
		const args = { ids: body.media ? [body.media] : [], book: String(body.book ?? ""), chapter: String(body.chapter ?? "") };
		return json({ said: await (path === "/api/attach" ? attach : detach)(env, who.lane, args) });
	}
	const one = path.match(/^\/api\/media\/(M\d{4,})$/);
	if (!one) return null;
	const id = one[1]!;
	if (request.method === "DELETE") return json({ said: await deleteMedia(env, who.lane, id) });
	if (request.method === "POST") {
		const body = (await request.json().catch(() => ({}))) as { title?: string; description?: string; collection?: string; tags?: string[] };
		const tags = Array.isArray(body.tags) ? body.tags.map(String) : undefined;
		await updateMedia(env, who.lane, id, { title: body.title, describe: body.description, collection: body.collection, tags }, ctx);
	}
	const detail = await mediaDetail(env, who.lane, id);
	return detail ? json(detail) : json({ error: "no such item" }, { status: 404 });
}

async function apiRoute(request: Request, env: Env, url: URL, who: Reader): Promise<Response> {
	const path = url.pathname;

	if (path === "/api/shelves") return json(await shelves(env, who.email));
	if (path === "/api/latest") return json(await latest(env, who.email));
	// Whether a chapter needs revision changes without a new edition, so the outline is asked for afresh.
	const edition = path.match(/^\/api\/book\/(B\d{4,})\/(\d+)$/);
	if (edition) {
		const book = await loadBook(env, edition[1]!, Number(edition[2]), url.searchParams.get("c") ?? undefined);
		return book ? json(book) : json({ error: "no such book" }, { status: 404 });
	}
	// The words of one chapter of one stored book at one edition never change, so the browser may keep them.
	const chapter = path.match(/^\/api\/html\/(B\d{4,})\/(\d+)$/);
	if (chapter) {
		const html = await chapterHtml(env, chapter[1]!, Number(chapter[2]), url.searchParams.get("c") ?? "");
		if (html === null) return json({ error: "no such chapter" }, { status: 404 });
		return json({ html }, { cache: "private, max-age=31536000, immutable" });
	}
	const marked = path.match(/^\/api\/marks\/(B\d{4,})$/);
	if (marked) return json(await marksFor(env, who.email, marked[1]!));
	if (path === "/api/marks" && request.method === "POST") {
		const body = (await request.json().catch(() => ({}))) as { book?: string; chapter?: string; edition?: number; read?: boolean };
		if (!/^B\d{4,}$/.test(body.book ?? "") || typeof body.chapter !== "string" || !body.chapter || !Number.isInteger(body.edition))
			return json({ error: "book, chapter and edition are needed" }, { status: 400 });
		await mark(env, who.email, body.book!, body.chapter.slice(0, 300), body.edition!, body.read !== false);
		return json({ ok: true });
	}
	if (path === "/api/facts") {
		const ids = (url.searchParams.get("ids") ?? "").split(",").filter(Boolean);
		return json(await facts(env, ids), { cache: "private, max-age=300" });
	}
	if (path === "/api/excerpt" && request.method === "POST") {
		if (who.lane.scope === "reader") return json(null);
		const body = (await request.json().catch(() => ({}))) as { source?: string; quote?: string };
		if (!/^S\d{4,}$/.test(body.source ?? "") || !body.quote) return json(null);
		return json(await excerpt(env, body.source!, body.quote.slice(0, 4000)));
	}
	if (path === "/api/search") {
		const q = (url.searchParams.get("q") ?? "").trim().slice(0, 200);
		return json(q ? await search(env, q) : []);
	}
	return json({ error: "not found" }, { status: 404 });
}
