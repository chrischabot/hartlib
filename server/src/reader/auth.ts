// Who is reading. The reading room is signed into with Google: the Worker runs the OpenID Connect code
// flow itself (with PKCE and a nonce), accepts only the addresses listed in READERS, and keeps a signed
// session cookie for a year. Each address reads as a lane, which the OAuth consent page also honours.
// Until GOOGLE_CLIENT_ID is set, a lane key signs in instead. The owner can also mint a sign-in link
// (POST /admin/reader-link), which signs a browser in when it is opened.
import { type Env, type Lane, laneForKey } from "../core";

const SESSION = "hartlib";
const PENDING = "hartlib_signin";
const DAY = 86400_000;
const SESSION_DAYS = 365;

export interface Reader {
	email: string;
	lane: Lane;
}

const hex = (bytes: ArrayBuffer | Uint8Array): string => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
const b64url = (bytes: ArrayBuffer | Uint8Array): string =>
	btoa(String.fromCharCode(...new Uint8Array(bytes)))
		.replace(/\+/g, "-")
		.replace(/\//g, "_")
		.replace(/=+$/, "");
const random = (n = 32): string => b64url(crypto.getRandomValues(new Uint8Array(n)));

export async function sign(env: Env, value: string): Promise<string> {
	const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.SESSION_SECRET ?? ""), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
	return hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value)));
}

export function same(a: string, b: string): boolean {
	if (a.length !== b.length) return false;
	let diff = 0;
	for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
	return diff === 0;
}

const cookie = (request: Request, name: string): string | null => {
	const m = (request.headers.get("Cookie") ?? "").match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
	return m ? decodeURIComponent(m[1]!) : null;
};

const secure = (env: Env): string => (env.ORIGIN.startsWith("https:") ? "; Secure" : "");

/** A signed value: fields joined by "|", then the signature. */
async function seal(env: Env, fields: string[]): Promise<string> {
	const value = fields.join("|");
	return encodeURIComponent(`${value}|${await sign(env, value)}`);
}

async function unseal(env: Env, raw: string | null): Promise<string[] | null> {
	if (!raw || !env.SESSION_SECRET) return null;
	const parts = raw.split("|");
	const mac = parts.pop() ?? "";
	if (!same(mac, await sign(env, parts.join("|")))) return null;
	return parts;
}

export async function readerOf(env: Env, request: Request): Promise<Reader | null> {
	const fields = await unseal(env, cookie(request, SESSION));
	if (fields?.[0] !== "v2" || Number(fields[3]) < Date.now()) return null;
	const lane = await env.DB.prepare("SELECT name, family, scope FROM lanes WHERE name = ?").bind(fields[2]).first<Lane>();
	return lane ? { email: fields[1]!, lane } : null;
}

/** For the OAuth consent page and stored images: the lane of the signed-in reader. */
export async function laneFromCookie(env: Env, request: Request): Promise<Lane | null> {
	return (await readerOf(env, request))?.lane ?? null;
}

async function startSession(env: Env, email: string, lane: string, next: string): Promise<Response> {
	const expires = Date.now() + SESSION_DAYS * DAY;
	const value = await seal(env, ["v2", email, lane, String(expires)]);
	const headers = new Headers({ Location: safeNext(next), "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
	headers.append("Set-Cookie", `${SESSION}=${value}; Path=/; Max-Age=${SESSION_DAYS * 86400}; HttpOnly; SameSite=Lax${secure(env)}`);
	headers.append("Set-Cookie", `${PENDING}=; Path=/auth; Max-Age=0; HttpOnly; SameSite=Lax${secure(env)}`);
	return new Response(null, { status: 303, headers });
}

export function signOut(env: Env): Response {
	return new Response(null, { status: 303, headers: { Location: "/", "Set-Cookie": `${SESSION}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secure(env)}` } });
}

/** Only a path on this site, never another origin. Judged as a browser resolves it, which drops tabs and reads "\" as "/". */
export function safeNext(next: string | null | undefined): string {
	const site = "https://library.invalid";
	if (!next?.startsWith("/") || /[\t\r\n]/.test(next) || !URL.canParse(next, site)) return "/";
	return new URL(next, site).origin === site ? next : "/";
}

export const googleConfigured = (env: Env): boolean => Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

/** READERS lists "address:lane" pairs, separated by commas. An address without a lane reads as the owner. */
function laneForEmail(env: Env, email: string): string | null {
	for (const entry of (env.READERS ?? "").split(",")) {
		const [address, lane] = entry.trim().split(":");
		if (address && address.toLowerCase() === email.toLowerCase()) return lane?.trim() || "owner";
	}
	return null;
}

const callback = (env: Env): string => `${env.ORIGIN}/auth/google/callback`;

export async function googleStart(env: Env, url: URL): Promise<Response> {
	const state = random();
	const nonce = random();
	const verifier = random(48);
	const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
	const pending = await seal(env, [state, nonce, verifier, safeNext(url.searchParams.get("next")), String(Date.now() + 10 * 60_000)]);
	const target = new URL("https://accounts.google.com/o/oauth2/v2/auth");
	for (const [k, v] of Object.entries({
		client_id: env.GOOGLE_CLIENT_ID!,
		redirect_uri: callback(env),
		response_type: "code",
		scope: "openid email",
		state,
		nonce,
		code_challenge: challenge,
		code_challenge_method: "S256",
		prompt: "select_account",
	}))
		target.searchParams.set(k, v);
	return new Response(null, {
		status: 302,
		headers: { Location: target.toString(), "Set-Cookie": `${PENDING}=${pending}; Path=/auth; Max-Age=600; HttpOnly; SameSite=Lax${secure(env)}` },
	});
}

export type SignInFailure = { problem: string };

export async function googleFinish(env: Env, request: Request, url: URL): Promise<Response | SignInFailure> {
	const pending = await unseal(env, cookie(request, PENDING));
	if (!pending || Number(pending[4]) < Date.now()) return { problem: "The sign-in took too long or started in another browser. Try again." };
	const [state, nonce, verifier, next] = pending as [string, string, string, string];
	if (url.searchParams.get("error")) return { problem: "Google did not complete the sign-in." };
	if (!same(url.searchParams.get("state") ?? "", state)) return { problem: "The sign-in could not be matched to this browser. Try again." };
	const response = await fetch("https://oauth2.googleapis.com/token", {
		method: "POST",
		headers: { "Content-Type": "application/x-www-form-urlencoded" },
		body: new URLSearchParams({
			code: url.searchParams.get("code") ?? "",
			client_id: env.GOOGLE_CLIENT_ID!,
			client_secret: env.GOOGLE_CLIENT_SECRET!,
			redirect_uri: callback(env),
			grant_type: "authorization_code",
			code_verifier: verifier,
		}),
	});
	if (!response.ok) return { problem: "Google refused the sign-in code. Try again." };
	const token = (await response.json()) as { id_token?: string };
	// The token came straight from Google's token endpoint over TLS, so its claims are checked rather than its signature.
	let claims: { iss?: string; aud?: string; exp?: number; nonce?: string; email?: string; email_verified?: boolean };
	try {
		const payload = token.id_token!.split(".")[1]!.replace(/-/g, "+").replace(/_/g, "/");
		claims = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(payload), (c) => c.charCodeAt(0)))) ?? {};
	} catch {
		return { problem: "Google's answer could not be read. Try again." };
	}
	const valid =
		["accounts.google.com", "https://accounts.google.com"].includes(claims.iss ?? "") &&
		claims.aud === env.GOOGLE_CLIENT_ID &&
		Number(claims.exp) * 1000 > Date.now() &&
		claims.nonce === nonce &&
		claims.email_verified === true;
	if (!valid || typeof claims.email !== "string") return { problem: "Google's answer did not check out. Try again." };
	const lane = laneForEmail(env, claims.email);
	if (!lane) return { problem: `${claims.email} is not a reader of this library.` };
	return startSession(env, claims.email, lane, next);
}

/** Local runs without Google: sign in with a lane key. */
export async function keySignIn(env: Env, request: Request): Promise<Response | SignInFailure> {
	const form = await request.formData();
	const lane = await laneForKey(env, String(form.get("key") ?? "").trim());
	if (!lane || !env.SESSION_SECRET) return { problem: "That key is not known." };
	return startSession(env, `${lane.name}@lane`, lane.name, String(form.get("next") ?? "/"));
}

// --- sign-in links

const linkKey = async (token: string): Promise<string> => `reader-link:${hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)))}`;

/** A link that signs a browser in as this reader. It works until it expires and may be opened on several devices. */
export async function mintLink(env: Env, email: string, lane: string, days: number): Promise<string> {
	const token = random(32);
	await env.OAUTH_KV.put(await linkKey(token), JSON.stringify({ email, lane }), { expirationTtl: Math.max(1, Math.min(days, 90)) * 86400 });
	return `${env.ORIGIN}/auth/link/${token}`;
}

export async function linkSignIn(env: Env, token: string): Promise<Response | SignInFailure> {
	const held = token.length >= 32 ? await env.OAUTH_KV.get<{ email: string; lane: string }>(await linkKey(token), "json") : null;
	if (!held) return { problem: "This sign-in link has expired." };
	return startSession(env, held.email, held.lane, "/");
}
