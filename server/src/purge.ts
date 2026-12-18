// Purging: the owner removes a source's content for good, because it should not be held at all.
import { type Env, type Lane, logEvent, need, refuse, unindexing } from "./core";
import { retireRestingOn } from "./fact-review";
import { unindexSemantic } from "./meaning";
import { getSource } from "./sources";
import { today } from "./text";

/** The bytes and the text go from every store, a tombstone stays, and facts resting only on it are retired. May be repeated. */
export async function purgeSource(env: Env, lane: Lane, id: string, why: string): Promise<string> {
	need(lane, "owner");
	const source = await getSource(env, id);
	if (!source) return refuse(`no source ${id}`);
	if (source.blob_key) await env.BLOBS.delete(source.blob_key);
	await env.DB.batch([
		env.DB.prepare("DELETE FROM source_text WHERE id = ?").bind(id),
		env.DB.prepare("INSERT INTO source_text (id, part, text) VALUES (?, 0, ?)").bind(id, `[purged ${today()}: ${why}]`),
		env.DB.prepare("UPDATE sources SET status = 'purged', blob_key = NULL WHERE id = ?").bind(id),
		...unindexing(env, [id]),
	]);
	const retired = await retireRestingOn(env, lane, id, why);
	const left = await unindexSemantic(env, [`source-${id}`]);
	await logEvent(env, lane, "purge", id, { why, retired });
	return [
		`${id} purged; a tombstone remains`,
		...(retired.length ? [`retired, because they rested only on it: ${retired.join(" ")}`] : []),
		...(left.length ? ["its text could not be removed from the index by meaning. Purge it again to retry"] : []),
	].join("; ");
}
