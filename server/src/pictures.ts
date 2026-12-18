// Pictures at the size they are looked at: small in a list, large on a page and for an agent.
import type { Env } from "./core";
import { WEB_IMAGE } from "./file-types";
import { getMedia, type MediaRow } from "./media";

const SIZES = { small: 480, large: 1600 } as const;
export type PictureSize = keyof typeof SIZES;
/** Types a browser draws, for when no smaller copy can be made. */
const DRAWN = new Set([...WEB_IMAGE, "image/svg+xml", "image/avif", "image/bmp"]);

/** The most of a picture that an agent is sent. */
const FOR_AGENT = 4_000_000;

/** A picture at most this wide and high. Null when it is of a type that neither the browser nor the library can show. */
export async function picture(env: Env, row: MediaRow, size: PictureSize): Promise<{ body: ReadableStream | ArrayBuffer; type: string; bytes: number } | null> {
	if (row.kind !== "image") return null;
	const original = async () => {
		const object = DRAWN.has(row.type) ? await env.BLOBS.get(row.blob_key) : null;
		return object && { body: object.body, type: row.type, bytes: object.size };
	};
	const edge = SIZES[size];
	// A drawing keeps its sharpness and an animation its movement; a picture already small gains nothing.
	const small = row.width !== null && row.width <= edge && (row.height ?? 0) <= edge && row.size < 400_000 && WEB_IMAGE.has(row.type);
	if (row.type === "image/svg+xml" || row.type === "image/gif" || small) return original();
	const key = `${row.blob_key}.${size}`;
	const made = await env.BLOBS.get(key);
	if (made) return { body: made.body, type: "image/webp", bytes: made.size };
	if (!env.IMAGES) return original();
	try {
		const object = await env.BLOBS.get(row.blob_key);
		if (!object) return null;
		const result = await env.IMAGES.input(object.body)
			.transform({ width: edge, height: edge, fit: "scale-down" })
			.output({ format: "image/webp", quality: size === "small" ? 78 : 85 });
		const bytes = await result.response().arrayBuffer();
		await env.BLOBS.put(key, bytes, { httpMetadata: { contentType: "image/webp" } });
		return { body: bytes, type: "image/webp", bytes: bytes.byteLength };
	} catch (error) {
		console.error("picture", row.id, size, error);
		return original();
	}
}

/** The picture as an agent is shown it, or null when it has none a model can open. */
export async function pictureFor(env: Env, id: string): Promise<{ data: string; mimeType: string } | null> {
	const row = await getMedia(env, id);
	const found = row && (await picture(env, row, "large"));
	if (!found) return null;
	if (!WEB_IMAGE.has(found.type) || found.bytes > FOR_AGENT) {
		if (found.body instanceof ReadableStream) await found.body.cancel().catch(() => undefined);
		return null;
	}
	const bytes = new Uint8Array(await new Response(found.body).arrayBuffer());
	let binary = "";
	for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	return { data: btoa(binary), mimeType: found.type };
}
