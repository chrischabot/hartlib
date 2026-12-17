// Sign-in for clients that cannot send a lane key in a header. The consent page asks which lane the
// client will speak as; the answer is proved with that lane's key, or chosen by the owner when signed in
// to the reading room.
import type { AuthRequest, OAuthHelpers } from "@cloudflare/workers-oauth-provider";
import { type Env, type Lane, peekLane } from "./core";
import { laneFromCookie, sign } from "./reader/auth";
import { plainPage } from "./reader/page";
import { escapeHtml as esc } from "./text";

export async function authorize(request: Request, env: Env, oauth: OAuthHelpers): Promise<Response> {
	const url = new URL(request.url);
	let auth: AuthRequest;
	try {
		// The request's parameters stay in the address across the form post, so they are parsed the same way both times.
		auth = await oauth.parseAuthRequest(new Request(url, { method: "GET", headers: request.headers }));
	} catch (error) {
		return plainPage("Sign in", `<h1>This sign-in request cannot be used</h1><p>${esc(error instanceof Error ? error.message : String(error))}</p>`, {
			status: 400,
		});
	}
	const client = await oauth.lookupClient(auth.clientId).catch(() => null);
	const clientName = client?.clientName || auth.clientId;
	const signedIn = await laneFromCookie(env, request);
	const owner = signedIn?.scope === "owner" ? signedIn : null;
	const token = owner ? await sign(env, `consent|${owner.name}|${url.search}`) : "";

	const form = async (problem = ""): Promise<Response> => {
		const lanes = owner ? (await env.DB.prepare("SELECT name, family, scope FROM lanes ORDER BY name").all<Lane>()).results : [];
		let redirectHost = auth.redirectUri;
		try {
			redirectHost = new URL(auth.redirectUri).host;
		} catch {
			// Shown as given.
		}
		const body = [
			"<h1>Connect to Hartlib</h1>",
			`<p><strong>${esc(clientName)}</strong> asks to use the library and will be sent back to <code>${esc(redirectHost)}</code>.</p>`,
			"<p>Choose the lane it speaks as. Each client takes the lane for its harness: a client running a Claude model takes an anthropic lane, a GPT model an openai lane, a Gemini model a google lane.</p>",
			problem ? `<p class="problem" role="alert">${esc(problem)}</p>` : "",
			`<form method="post" action="/authorize${esc(url.search)}">`,
			owner
				? `<input type="hidden" name="csrf" value="${token}"><select class="field" name="lane" aria-label="Lane">${lanes.map((l) => `<option value="${esc(l.name)}">${esc(l.name)} (${esc(l.family)}, ${esc(l.scope)})</option>`).join("")}</select><button class="button" type="submit">Approve</button>`
				: '<input class="field" type="password" name="key" placeholder="The lane’s key" aria-label="The lane’s key" autocomplete="off" required><button class="button" type="submit">Approve</button><p>The key is in <code>~/.config/hartlib/keys.json</code> on the owner’s machine.</p>',
			"</form>",
		].join("");
		return plainPage("Connect", body, { status: problem ? 401 : 200, wide: true });
	};

	if (request.method !== "POST") return form();
	const posted = await request.formData();
	let lane: Lane | null = null;
	if (owner && posted.get("csrf") === token && token) {
		lane = await env.DB.prepare("SELECT name, family, scope FROM lanes WHERE name = ?")
			.bind(String(posted.get("lane") ?? ""))
			.first<Lane>();
	} else {
		lane = await peekLane(env, String(posted.get("key") ?? "").trim());
	}
	if (!lane) return form("That key or lane is not known.");
	const { redirectTo } = await oauth.completeAuthorization({
		request: auth,
		userId: lane.name,
		metadata: { client: clientName, approved: new Date().toISOString() },
		scope: auth.scope,
		props: { lane: lane.name },
	});
	return new Response(null, { status: 302, headers: { Location: redirectTo } });
}
