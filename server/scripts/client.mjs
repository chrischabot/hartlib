// Talks to a running library as a lane: tools over MCP, and pages as a signed-in reader.
export function client(origin, keys) {
	let nextId = 1;
	async function rpc(lane, method, params) {
		const response = await fetch(`${origin}/mcp`, {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				Accept: "application/json, text/event-stream",
				"MCP-Protocol-Version": "2025-06-18",
				...(lane ? { Authorization: `Bearer ${keys[lane]}` } : {}),
			},
			body: JSON.stringify({ jsonrpc: "2.0", id: nextId++, method, params }),
		});
		const body = await response.text();
		if (!response.ok) return { status: response.status, body };
		const data = (response.headers.get("content-type") ?? "").includes("event-stream")
			? body
					.split("\n")
					.filter((l) => l.startsWith("data:"))
					.map((l) => JSON.parse(l.slice(5)))
					.find((m) => m.id !== undefined)
			: JSON.parse(body);
		if (data.error) return { status: response.status, error: data.error };
		return { status: response.status, result: data.result };
	}

	async function call(lane, name, input = {}, patience = 3) {
		const reply = await rpc(lane, "tools/call", { name, arguments: input });
		if (!reply.result) throw new Error(`${name} as ${lane}: ${JSON.stringify(reply).slice(0, 400)}`);
		// The library names a time to come back when many read at once.
		const wait = reply.result._meta?.retryAfterMs;
		if (wait && patience > 0) {
			await new Promise((resolve) => setTimeout(resolve, wait));
			return call(lane, name, input, patience - 1);
		}
		return { text: reply.result.content.map((c) => c.text ?? `[${c.type}]`).join("\n"), refused: reply.result.isError === true };
	}

	const signIn = (key, next = "/") => fetch(`${origin}/signin`, { method: "POST", redirect: "manual", body: new URLSearchParams({ key, next }) });

	/** A fetch that carries a lane's reading-room session and reports a redirect instead of following it. */
	async function reader(lane) {
		const cookie = (await signIn(keys[lane])).headers.getSetCookie()[0]?.split(";")[0];
		if (!cookie) throw new Error(`${lane} could not sign in`);
		return (path, init = {}) => fetch(`${origin}${path}`, { redirect: "manual", ...init, headers: { Cookie: cookie, ...init.headers } });
	}

	return { rpc, call, signIn, reader };
}
