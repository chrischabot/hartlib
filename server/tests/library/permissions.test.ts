import { describe, expect, test } from "vitest";
import { attach, detach } from "../../src/attachments";
import { reviewBook } from "../../src/book-review";
import { fileBook, reviseBook } from "../../src/books";
import { fileNote, inquire, request, subscribe } from "../../src/desk";
import { reviewFact } from "../../src/fact-review";
import { addEvidence, fileFact } from "../../src/facts";
import { deleteMedia, keepMedia, updateMedia } from "../../src/media";
import { openUpload } from "../../src/media-http";
import { purgeSource } from "../../src/purge";
import { capture, readSource, reviewSource } from "../../src/sources";
import { read } from "../../src/views";
import { attachPart, foldBook } from "../../src/volumes";
import { withdraw } from "../../src/withdraw";
import { LANES, library } from "./harness";

const { claude, companion } = LANES;
const it = library();

/** Everything that changes the library, with arguments that would be accepted or refused for another reason. */
const WRITES: Record<string, (lane: typeof claude) => Promise<string>> = {
	"capture a source": (lane) => capture(it.env, lane, { url: "https://example.com/", title: "x", why: "x", rating: 1, text: "x".repeat(300) }),
	"file a fact": (lane) => fileFact(it.env, lane, { text: "x" }, undefined),
	"add evidence": (lane) => addEvidence(it.env, lane, "F0001", {}),
	"review a fact": (lane) => reviewFact(it.env, lane, { fact: "F0001", verdict: "supported" }),
	"file a book": (lane) => fileBook(it.env, lane, { kind: "study", title: "x", text: "## Abstract\n\nx" }),
	"revise a book": (lane) => reviseBook(it.env, lane, { book: "B0001", chapter: "x", text: "x", base_edition: 1 }),
	"review a book": (lane) => reviewBook(it.env, lane, { book: "B0001", result: "pass" }),
	"fold a book": (lane) => foldBook(it.env, lane, { book: "B0001", fold: "B0002", note: "x" }),
	"attach a part": (lane) => attachPart(it.env, lane, { book: "B0001", part: "B0002" }),
	"judge a source": (lane) => reviewSource(it.env, lane, { source: "S0001", why: "x" }),
	"leave a note": (lane) => fileNote(it.env, lane, { text: "x" }),
	"open an inquiry": (lane) => inquire(it.env, lane, { statement: { objective: "x", decision: "x" } }),
	"keep a notebook": async (lane) => inquire(it.env, lane, { id: await anInquiry(), end_sitting: true }),
	"take a request": (lane) => request(it.env, lane, { action: "accept", id: "R0001" }),
	"open an upload address": (lane) => openUpload(it.env, lane, {}),
	"add a file": (lane) => keepMedia(it.env, lane, { blob_key: "x", sha256: "x", size: 1, name: "x.png" }, {}).then((kept) => kept.said),
	"describe a file": (lane) => updateMedia(it.env, lane, "M0001", { title: "x" }),
	"attach a file": (lane) => attach(it.env, lane, { ids: ["M0001"], book: "B0001", chapter: "x" }),
	"detach a file": (lane) => detach(it.env, lane, { ids: ["M0001"], book: "B0001", chapter: "x" }),
	"add a subscription": (lane) => subscribe(it.env, lane, { action: "add", url: "https://example.com/", title: "x" }),
};
const OWNERS: typeof WRITES = {
	"purge a source": (lane) => purgeSource(it.env, lane, "S0001", "x"),
	"delete a file": (lane) => deleteMedia(it.env, lane, "M0001"),
	"withdraw a book": (lane) => withdraw(it.env, lane, { id: "B0001", why: "x" }),
};
let inquiry: string | undefined;
async function anInquiry(): Promise<string> {
	inquiry ??= (await inquire(it.env, claude, { statement: { objective: "x", decision: "x" } })).match(/I\d+/)![0];
	return inquiry;
}

describe("a reader, who may be a voice companion or an app under construction", () => {
	test.each(Object.entries({ ...WRITES, ...OWNERS }))("cannot %s", async (_, attempt) => {
		await anInquiry();
		const events = () => it.row<{ n: number }>("SELECT count(*) AS n FROM events");
		const before = await events();
		await expect(attempt(companion)).rejects.toThrow(/^a reader's key cannot do this/);
		expect(await events()).toEqual(before);
	});

	test("is told what a source is, and never what it says", async () => {
		const source = await it.source("The stored words themselves.");
		await expect(readSource(it.env, companion, source)).rejects.toThrow(/reader's key cannot/);
		await expect(read(it.env, companion, { id: source, around: "stored words" })).rejects.toThrow(/reader's key cannot/);
		const shown = await read(it.env, companion, { id: source });
		expect(shown).toContain("A page");
		expect(shown).not.toContain("stored words");
	});
});

test.each(Object.entries(OWNERS))("a researcher cannot %s", async (_, attempt) => {
	await expect(attempt(claude)).rejects.toThrow(/^a researcher's key cannot do this; it needs owner/);
});
