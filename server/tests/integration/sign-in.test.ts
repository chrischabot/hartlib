import { createHash, randomBytes } from "node:crypto";
import { describe, expect, inject, test } from "vitest";
import { client } from "../../scripts/client.mjs";

const origin = inject("origin");
const keys = inject("keys");
const library = client(origin, keys);
const REDIRECT = "https://client.test/callback";

/** A client that has registered itself and is about to ask for a lane. */
async function connect(name = "Test client") {
	const registered = await fetch(`${origin}/register`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ client_name: name, redirect_uris: [REDIRECT], token_endpoint_auth_method: "none" }),
	});
	expect(registered.status).toBe(201);
	const { client_id } = (await registered.json()) as { client_id: string };
	const verifier = randomBytes(32).toString("base64url");
	const ask = new URLSearchParams({
		response_type: "code",
		client_id,
		redirect_uri: REDIRECT,
		state: "s1",
		scope: "library",
		code_challenge: createHash("sha256").update(verifier).digest("base64url"),
		code_challenge_method: "S256",
	});
	const consent = `${origin}/authorize?${ask}`;
	const token = async (fields: Record<string, string>) => {
		const reply = await fetch(`${origin}/token`, { method: "POST", body: new URLSearchParams({ client_id, ...fields }) });
		return { status: reply.status, body: (await reply.json()) as { access_token: string; refresh_token: string } };
	};
	const redeem = (location: string | null, code_verifier = verifier) => {
		const back = new URL(location!);
		expect(back.searchParams.get("state")).toBe("s1");
		return token({ grant_type: "authorization_code", code: back.searchParams.get("code")!, redirect_uri: REDIRECT, code_verifier });
	};
	return { consent, token, redeem };
}
const speaksAs = async (access: string) => (await client(origin, { token: access }).call("token", "brief")).text.match(/YOU ARE: lane (\w+)/)?.[1];
const post = (url: string, form: Record<string, string>, headers = {}) =>
	fetch(url, { method: "POST", redirect: "manual", headers, body: new URLSearchParams(form) });

describe("a client that signs in instead of sending a key", () => {
	test("takes the lane whose key is given, and keeps it when the token is renewed", async () => {
		const { consent, token, redeem } = await connect("<b>Muse</b>");
		const page = await (await fetch(consent)).text();
		expect(page).toContain("&lt;b&gt;Muse&lt;/b&gt;");
		expect(page).toContain("<code>client.test</code>");

		expect((await post(consent, { key: "hl_codex_wrong" })).status).toBe(401);
		const approved = await post(consent, { key: keys.codex! });
		expect(approved.status).toBe(302);
		const { body } = await redeem(approved.headers.get("location"));
		expect(await speaksAs(body.access_token)).toBe("codex");
		const renewed = await token({ grant_type: "refresh_token", refresh_token: body.refresh_token });
		expect(await speaksAs(renewed.body.access_token)).toBe("codex");
	});

	test("is given nothing without the secret it began with", async () => {
		const { consent, redeem } = await connect();
		const approved = await post(consent, { key: keys.codex! });
		expect((await redeem(approved.headers.get("location"), randomBytes(32).toString("base64url"))).status).toBe(400);
		expect((await client(origin, { token: "made-up" }).rpc("token", "tools/list", {})).status).toBe(401);
	});

	test("the owner, signed in, chooses a lane; another site cannot choose for them", async () => {
		const { consent, redeem } = await connect();
		const cookie = (await library.signIn(keys.owner!)).headers.getSetCookie()[0]!.split(";")[0]!;
		const page = await (await fetch(consent, { headers: { Cookie: cookie } })).text();
		expect(page).toContain('<option value="gemini">');
		const csrf = page.match(/name="csrf" value="([0-9a-f]{64})"/)![1]!;
		expect((await post(consent, { lane: "owner", csrf: "0".repeat(64) }, { Cookie: cookie })).status).toBe(401);
		const approved = await post(consent, { lane: "gemini", csrf }, { Cookie: cookie });
		expect(await speaksAs((await redeem(approved.headers.get("location"))).body.access_token)).toBe("gemini");
	});

	test("an unknown client or a changed return address is turned away", async () => {
		const { consent } = await connect();
		for (const [field, value] of [
			["client_id", "nobody"],
			["redirect_uri", "https://evil.test/"],
		] as const) {
			const url = new URL(consent);
			url.searchParams.set(field, value);
			const reply = await fetch(url, { redirect: "manual" });
			expect(reply.status, field).toBe(400);
		}
	});
});

describe("a sign-in link", () => {
	const mint = (body: object, key = keys.owner) =>
		fetch(`${origin}/admin/reader-link`, { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: JSON.stringify(body) });

	test("signs in as the lane it was made for, more than once", async () => {
		const { url } = (await (await mint({ email: "guest@example.com", lane: "companion", days: 1 })).json()) as { url: string };
		for (let device = 0; device < 2; device++) {
			const opened = await fetch(url, { redirect: "manual" });
			expect(opened.status).toBe(303);
			expect(opened.headers.get("referrer-policy")).toBe("no-referrer");
			const page = await fetch(`${origin}/`, { headers: { Cookie: opened.headers.getSetCookie()[0]!.split(";")[0]! } });
			expect(await page.text()).toContain("guest@example.com");
		}
	});

	test("is the owner's to make, and a made-up one opens nothing", async () => {
		expect((await mint({ email: "x@example.com" }, keys.claude)).status).toBe(401);
		expect((await mint({})).status).toBe(400);
		expect((await mint({ email: "x@example.com", lane: "nobody" })).status).toBe(400);
		expect((await fetch(`${origin}/auth/link/${"x".repeat(43)}`, { redirect: "manual" })).status).toBe(403);
	});
});

test("signing out ends the session in this browser", async () => {
	const read = await library.reader("owner");
	const out = await read("/signout");
	expect(out.headers.get("set-cookie")).toMatch(/^hartlib=; .*Max-Age=0/);
});
