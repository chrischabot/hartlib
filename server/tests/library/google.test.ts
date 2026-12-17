import { describe, expect, test } from "vitest";
import { googleFinish, googleStart, readerOf } from "../../src/reader/auth";
import { HOUR, library } from "./harness";

const it = library();
const TOKEN = "https://oauth2.googleapis.com/token";
const env = () => ({ ...it.env, GOOGLE_CLIENT_ID: "client", GOOGLE_CLIENT_SECRET: "secret", READERS: "reader@example.com:companion, boss@example.com" });
const base64url = (bytes: string | Uint8Array) => Buffer.from(bytes).toString("base64url");
const cookieOf = (response: Response) => response.headers.getSetCookie()[0]!.split(";")[0]!;

/** A sign-in up to Google sending the browser back, with the claims Google would then vouch for. */
async function begin(next = "/b/B0001") {
	const started = await googleStart(env(), new URL(`https://library.test/auth/google?next=${encodeURIComponent(next)}`));
	const asked = new URL(started.headers.get("Location")!).searchParams;
	const claims = {
		iss: "https://accounts.google.com",
		aud: "client",
		exp: Date.now() / 1000 + 3600,
		nonce: asked.get("nonce"),
		email: "Reader@example.com",
		email_verified: true,
	};
	const finish = async (
		changes: object = {},
		{ state = asked.get("state")!, cookie = cookieOf(started), answer = undefined as object | undefined, back = undefined as URL | undefined } = {},
	) => {
		it.web.set(
			TOKEN,
			answer ?? { type: "application/json", body: JSON.stringify({ id_token: `e30.${base64url(JSON.stringify({ ...claims, ...changes }))}.sig` }) },
		);
		const url = back ?? new URL(`https://library.test/auth/google/callback?code=abc&state=${encodeURIComponent(state)}`);
		return googleFinish(env(), new Request(url, { headers: { Cookie: cookie } }), url);
	};
	return { asked, finish };
}

test("signs in the reader Google vouches for, as their lane, where they were going", async () => {
	const { asked, finish } = await begin();
	expect(Object.fromEntries(asked)).toMatchObject({
		client_id: "client",
		redirect_uri: "https://library.test/auth/google/callback",
		response_type: "code",
		code_challenge_method: "S256",
	});
	const done = (await finish()) as Response;
	expect(done.headers.getSetCookie()).toEqual([
		expect.stringMatching(/; Max-Age=31536000; HttpOnly; SameSite=Lax; Secure$/),
		expect.stringMatching(/^hartlib_signin=; .*Max-Age=0/),
	]);
	expect([done.status, done.headers.get("Location")]).toEqual([303, "/b/B0001"]);
	const who = await readerOf(env(), new Request("https://library.test/", { headers: { Cookie: cookieOf(done) } }));
	expect(who).toEqual({ email: "Reader@example.com", lane: { name: "companion", family: "reader", scope: "reader" } });

	const sent = new URLSearchParams(String(it.sent.find(({ url }) => url === TOKEN)!.init!.body));
	const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(sent.get("code_verifier")!)));
	expect(base64url(digest), "the verifier matches the challenge sent first").toBe(asked.get("code_challenge"));
});

test("an address listed without a lane reads as the owner, and a session ends after a year", async () => {
	const done = (await (await begin()).finish({ email: "boss@example.com" })) as Response;
	const request = new Request("https://library.test/", { headers: { Cookie: cookieOf(done) } });
	expect((await readerOf(env(), request))?.lane.scope).toBe("owner");
	it.pass(366 * 24 * HOUR);
	expect(await readerOf(env(), request)).toBeNull();
});

describe("refuses", () => {
	test.each([
		["a token for another application", { aud: "other" }],
		["a token from another issuer", { iss: "https://evil.test" }],
		["an expired token", { exp: 1 }],
		["a replayed token", { nonce: "old" }],
		["an address Google has not verified", { email_verified: false }],
		["a token without an address", { email: undefined }],
	])("%s", async (_, changes) => {
		expect(await (await begin()).finish(changes)).toEqual({ problem: "Google's answer did not check out. Try again." });
	});

	test("someone who is not a reader", async () => {
		expect(await (await begin()).finish({ email: "stranger@example.com" })).toEqual({ problem: "stranger@example.com is not a reader of this library." });
	});

	test("a session or a state changed by one character", async () => {
		const flip = (text: string, at: number) => text.slice(0, at) + (text[at] === "0" ? "1" : "0") + text.slice(at + 1);
		const mine = await begin();
		expect(await mine.finish({}, { state: flip(mine.asked.get("state")!, 5) })).toMatchObject({ problem: expect.stringContaining("could not be matched") });
		const session = cookieOf((await mine.finish()) as Response);
		const read = (cookie: string) => readerOf(env(), new Request("https://library.test/", { headers: { Cookie: cookie } }));
		expect(await read(session)).not.toBeNull();
		expect(await read(flip(session, session.length - 1)), "signature").toBeNull();
		expect(await read(session.replace("companion", "codexxxxx")), "lane").toBeNull();
		const { SESSION_SECRET: _none, ...unset } = env();
		expect(await readerOf(unset, new Request("https://library.test/", { headers: { Cookie: session } })), "no secret").toBeNull();
	});

	test("a sign-in the reader gave up at Google", async () => {
		const back = new URL("https://library.test/auth/google/callback?error=access_denied");
		const { finish } = await begin();
		expect(await finish({}, { back })).toEqual({ problem: "Google did not complete the sign-in." });
	});

	test("a sign-in this browser did not start, or started too long ago", async () => {
		const mine = await begin();
		expect(await mine.finish({}, { state: "forged" })).toMatchObject({ problem: expect.stringContaining("could not be matched") });
		expect(await mine.finish({}, { cookie: "" })).toMatchObject({ problem: expect.stringContaining("another browser") });
		it.pass(11 * 60_000);
		expect(await mine.finish()).toMatchObject({ problem: expect.stringContaining("took too long") });
	});

	test.each([
		[{ status: 400 }, "Google refused the sign-in code. Try again."],
		[{ body: "{}" }, "Google's answer could not be read. Try again."],
		[{ body: '{"id_token":"a.!!!.c"}' }, "Google's answer could not be read. Try again."],
		[{ body: `{"id_token":"a.${base64url("null")}.c"}` }, "Google's answer did not check out. Try again."],
	])("an answer that is not a token: %j", async (answer, problem) => {
		expect(await (await begin()).finish({}, { answer })).toEqual({ problem });
	});
});
