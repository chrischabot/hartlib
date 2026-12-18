// Hartlib: a research library reached over MCP. This Worker stores, checks and serves; it does no research and runs no model.
import { getOAuthApi, OAuthProvider, type OAuthProviderOptions } from "@cloudflare/workers-oauth-provider";
import { createMcpHandler } from "agents/mcp/server";
import { check, importRecords, reindex } from "./admin";
import { type Env, json, type Lane, laneForKey, laneNamed, peekLane } from "./core";
import { addressedTo, openRequests, runSubscriptions } from "./desk";
import { putAwayWhole } from "./editions";
import { bareType, PDF, WEB_IMAGE } from "./file-types";
import { mediaRoutes } from "./media-http";
import { authorize } from "./oauth";
import { laneFromCookie, mintLink } from "./reader/auth";
import { plainPage } from "./reader/page";
import { reader } from "./reader/routes";
import type { RequestData } from "./records";
import { getSource } from "./sources";
import { now } from "./text";
import { buildServer } from "./tools";

export { ReadDesk } from "./read-desk";

import { lastBrief } from "./views";

const text = (body: string, status = 200, headers: Record<string, string> = {}): Response =>
	new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8", ...headers } });

function bearer(request: Request): string | null {
	const header = request.headers.get("Authorization") ?? "";
	const match = header.match(/^Bearer\s+(\S+)$/i);
	return match ? match[1]! : null;
}

async function laneOf(env: Env, request: Request): Promise<Lane | null> {
	const key = bearer(request);
	if (key) return laneForKey(env, key);
	return laneFromCookie(env, request);
}

/** The MCP endpoint. The caller is already identified: by an OAuth grant, or by a lane key accepted as an external token. */
async function mcp(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
	// A lane key was looked up to be accepted. A grant holds only the lane's name, and the lane may be gone or changed since.
	const known = (ctx as ExecutionContext<{ lane?: string | Lane } | undefined>).props?.lane;
	const lane = typeof known === "string" ? await laneNamed(env, known) : (known ?? null);
	if (!lane) return text("This grant names a lane that no longer exists. Sign in again.", 403);
	const handler = createMcpHandler(() => buildServer(env, lane, ctx), {
		route: "/mcp",
		allowedOriginHostnames: [new URL(env.ORIGIN).hostname, "localhost", "127.0.0.1"],
		onerror: (error) => console.error("mcp", error),
	});
	// A listening stream is told nothing when it opens: a client answers "the tools changed" by connecting again, without end.
	return handler.fetch(request, { authInfo: { token: "", clientId: lane.name, scopes: [lane.scope] } });
}

/** Everything that is not the MCP endpoint or the OAuth protocol itself. */
async function rest(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
	const url = new URL(request.url);
	const path = url.pathname;

	if (path === "/authorize") return authorize(request, env, getOAuthApi(optionsFor(env), env));

	// How many requests wait for a lane, for a session-start hook. It does not mark the lane as present.
	if (path === "/notices") {
		const key = bearer(request);
		const lane = key ? await peekLane(env, key) : null;
		if (!lane) return Response.json({ error: "a lane key is needed" }, { status: 401 });
		// Only what arrived since the lane last read its brief, so that a standing request does not greet every session.
		const since = await lastBrief(env, lane);
		const waiting =
			lane.scope === "reader"
				? []
				: (await openRequests(env)).filter((r) => r.status === "open" && addressedTo(r, lane) && String(json<RequestData>(r.data, {}).created ?? "") > since);
		return Response.json({
			lane: lane.name,
			count: waiting.length,
			requests: waiting.map((r) => ({
				id: r.id,
				kind: r.kind,
				from: r.from_lane,
				what: String(json<RequestData>(r.data, {}).what ?? "").slice(0, 140),
			})),
		});
	}

	const media = await mediaRoutes(request, env, ctx, url, () => laneOf(env, request));
	if (media) return media;

	// A file handed over in two steps by capture: the token in the address is the permission.
	const upload = path.match(/^\/upload\/([a-f0-9]{64})$/);
	if (upload) {
		if (request.method !== "PUT" && request.method !== "POST") return text("Send the file with PUT.", 405);
		const row = await env.DB.prepare("SELECT id, created FROM uploads WHERE token = ? AND json_extract(pending, '$.media') IS NULL")
			.bind(upload[1])
			.first<{ id: string; created: string }>();
		if (!row || Date.parse(row.created) < Date.now() - 3600_000)
			return text("This upload address is unknown or older than an hour. Ask capture for a new one.", 404);
		// Straight into the bucket, so that a large file is refused before it is taken in and a small one never fills the memory.
		const size = Number(request.headers.get("Content-Length"));
		if (!request.body || !size) return text("The file is empty, or was sent without its length.", 400);
		if (size > 25_000_000) return text("The file is larger than 25 MB.", 413);
		const type = request.headers.get("Content-Type") ?? "application/octet-stream";
		const blobKey = `uploads/${row.id}`;
		try {
			await env.BLOBS.put(blobKey, request.body.pipeThrough(new FixedLengthStream(size)), { httpMetadata: { contentType: type } });
		} catch (error) {
			console.error("upload", error);
			return text("The file did not arrive whole. Send it again.", 400);
		}
		await env.DB.prepare("UPDATE uploads SET blob_key = ?, content_type = ?, size = ? WHERE id = ?").bind(blobKey, type, size, row.id).run();
		return text(`Received ${size} bytes as ${type}. Now call capture again with upload_id "${row.id}".\n`);
	}

	// A stored image, for a reviewer to compare with its description.
	const blob = path.match(/^\/blob\/(S\d{4,})$/);
	if (blob) {
		const lane = await laneOf(env, request);
		if (!lane || lane.scope === "reader") return text("A researcher's key is needed.", 401);
		const source = await getSource(env, blob[1]!);
		if (!source?.blob_key) return text("No stored file.", 404);
		const object = await env.BLOBS.get(source.blob_key);
		if (!object) return text("No stored file.", 404);
		const type = bareType(object.httpMetadata?.contentType);
		// Stored pages are strangers' HTML: serve them as text so a browser never runs them.
		const safe = WEB_IMAGE.has(type) || type === PDF ? type : "text/plain; charset=utf-8";
		return new Response(object.body, { headers: { "Content-Type": safe, "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=3600" } });
	}

	if (path.startsWith("/admin/")) {
		const lane = bearer(request) ? await laneForKey(env, bearer(request)!) : null;
		if (lane?.scope !== "owner") return text("The owner's key is needed.", 401);
		if (path === "/admin/import" && request.method === "POST") return Response.json(await importRecords(env, await request.json()));
		if (path === "/admin/reindex" && request.method === "POST") {
			return Response.json(
				await reindex(env, url.searchParams.get("kind") ?? "fact", url.searchParams.get("after") ?? "", Number(url.searchParams.get("count") ?? 20)),
			);
		}
		if (path === "/admin/check")
			return Response.json(await check(env, url.searchParams.get("after") ?? "", Number(url.searchParams.get("count") ?? 150), url.searchParams.has("full")));
		const put = path.match(/^\/admin\/blob\/(sources\/S\d{4,}\.[a-z0-9]+)$/);
		if (put && request.method === "PUT") {
			await env.BLOBS.put(put[1]!, await request.arrayBuffer(), {
				httpMetadata: { contentType: request.headers.get("Content-Type") ?? "application/octet-stream" },
			});
			return text("stored\n");
		}
		// A link that signs a browser in to the reading room: {"email": "...", "lane": "owner", "days": 30}.
		if (path === "/admin/reader-link" && request.method === "POST") {
			const body = (await request.json().catch(() => ({}))) as { email?: string; lane?: string; days?: number };
			if (!body.email) return text("email is needed", 400);
			const target = await laneNamed(env, body.lane ?? "owner", false);
			if (!target) return text("no such lane", 400);
			return Response.json({ url: await mintLink(env, body.email, target.name, body.days ?? 30) });
		}
		if (path === "/admin/subscriptions" && request.method === "POST") {
			await runSubscriptions(env, ctx);
			return text(`ran; ${await putAwayWhole(env, 20)} earlier editions put away\n`);
		}
		return text("Not found.", 404);
	}

	if (path === "/health") return Response.json({ ok: true, at: now() });
	const page = await reader(request, env, url, ctx);
	if (page) return page;
	// The reading room's static files: the script, fonts, icons and manifest.
	const file = await env.ASSETS.fetch(request);
	if (file.status !== 404) return file;
	return plainPage("Not found", "<h1>Not found</h1><p>There is nothing at this address.</p>", { status: 404 });
}

// The protected resource is this deployment's own /mcp address, so a local run and the deployed one each name themselves.
const optionsFor = (env: Env): OAuthProviderOptions<Env> => ({
	apiRoute: "/mcp",
	apiHandler: { fetch: mcp },
	defaultHandler: { fetch: rest },
	authorizeEndpoint: "/authorize",
	tokenEndpoint: "/token",
	clientRegistrationEndpoint: "/register",
	// Clients may identify themselves by a metadata document at their client_id address instead of registering.
	clientIdMetadataDocumentEnabled: true,
	allowPrivateUseRedirectUris: true,
	scopesSupported: ["library"],
	accessTokenTTL: 3600,
	refreshTokenTTL: 180 * 86400,
	resourceMetadata: { resource: `${env.ORIGIN}/mcp`, resource_name: "Hartlib research library", scopes_supported: ["library"] },
	// A lane key sent as a bearer token is accepted directly; OAuth is for clients that cannot send one.
	resolveExternalToken: async ({ token, env }) => {
		const lane = await laneForKey(env, token);
		return lane ? { props: { lane }, audience: `${env.ORIGIN}/mcp` } : null;
	},
});
let provider: OAuthProvider<Env> | undefined;

export default {
	fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
		provider ??= new OAuthProvider<Env>(optionsFor(env));
		return provider.fetch(request, env, ctx);
	},
	async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
		await runSubscriptions(env, ctx);
		await putAwayWhole(env, 20);
	},
} satisfies ExportedHandler<Env>;
