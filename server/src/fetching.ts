// What comes from elsewhere is waited for only so long and read only so far: a site may never answer, or never stop.

const AGENT = "hartlib/1.0 (research library; +https://github.com/chrischabot/hartlib)";
export const PAGE_LIMIT = 20_000_000;

export class TooLarge extends Error {}

/** A body as far as the limit. Past it, what was read (cut) or TooLarge, and the rest is not taken in. */
export async function bodyWithin(from: Response | Request, limit: number, cut = false): Promise<ArrayBuffer> {
	const tooLarge = async (): Promise<never> => {
		await from.body?.cancel().catch(() => undefined);
		throw new TooLarge(`it is larger than ${limit / 1_000_000} MB`);
	};
	// The length a sender gives can be missing or wrong, so what arrives is counted as well.
	if (!cut && Number(from.headers.get("Content-Length")) > limit) return tooLarge();
	const parts: Uint8Array[] = [];
	let size = 0;
	const reader = from.body?.getReader();
	while (reader && size <= limit) {
		const { done, value } = await reader.read();
		if (done) break;
		parts.push(value);
		size += value.byteLength;
	}
	if (size > limit) {
		await reader!.cancel().catch(() => undefined);
		if (!cut) throw new TooLarge(`it is larger than ${limit / 1_000_000} MB`);
	}
	const whole = new Uint8Array(Math.min(size, limit));
	let at = 0;
	for (const part of parts) {
		whole.set(part.subarray(0, whole.length - at), at);
		at += part.byteLength;
	}
	return whole.buffer;
}

/** Asks for a page, which may take this many seconds to arrive whole. */
export const ask = (url: string, seconds: number, headers: Record<string, string> = {}): Promise<Response> =>
	fetch(url, { headers: { "User-Agent": AGENT, ...headers }, redirect: "follow", signal: AbortSignal.timeout(seconds * 1000) });
