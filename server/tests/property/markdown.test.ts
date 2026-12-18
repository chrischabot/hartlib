import fc from "fast-check";
import { expect, test } from "vitest";
import { type Media, preview, renderChapter } from "../../src/reader/markdown";

/** Every tag the renderer is allowed to emit, with exactly the attributes it writes. Anything else came from the book. */
const OWN_TAGS = [
	/^<\/?(?:p|h[2-6]|ul|li|code|pre|strong|em|blockquote|table|thead|tbody|tr)>$/,
	/^<(?:hr|ol|\/ol|\/a|\/button|\/div|\/td|\/th|td|th)>$/,
	/^<ol start="\d+">$/,
	/^<div class="table">$/,
	/^<t[dh] style="text-align:(?:center|right)">$/,
	/^<a class="ref" href="\/b\/B\d{4,}">$/,
	/^<a href="(?:https?:\/\/|\/)[^"<>]*"(?: rel="noreferrer" target="_blank")?>$/,
	/^<\/?(?:figcaption|figure|video|audio)>$/,
	/^<figure class="plate">$/,
	/^<div class="plates">$/,
	/^<p class="(?:file|gone)">$/,
	/^<a href="\/media\/M\d{4,}" data-m="M\d{4,}">$/,
	/^<img src="\/media\/M\d{4,}\/large" alt="[^"<>]*"(?: width="\d+" height="\d+")? loading="lazy" decoding="async">$/,
	/^<(?:video|audio) src="\/media\/M\d{4,}\/file(?:#t=0\.1)?" aria-label="[^"<>]*" controls preload="(?:metadata|none)"(?: playsinline)?>$/,
	/^<button type="button" class="ref" data-f="F\d{4,}">$/,
	/^<button type="button" class="fn" aria-haspopup="dialog" data-f="F\d{4,}(?: F\d{4,})*" aria-label="Note \d+, \d+ facts?">$/,
];

const media: Media = new Map(
	["image", "video", "audio", "document"].map((kind, i) => [
		`M000${i + 1}`,
		{ id: `M000${i + 1}`, kind, type: "x", name: '"><script>.png', width: kind === "image" ? 8 : null, height: kind === "image" ? 6 : null },
	]),
);
const placed = fc
	.tuple(
		fc.constantFrom("", "Mara", '" onerror="alert(1)', "<b>", "**loud** [^F0012]", "B0001"),
		fc.constantFrom("M0001", "M0002", "M0003", "M0004", "M0009", "/media/M0001"),
	)
	.map(([caption, id]) => `\n![${caption}](${id})\n`);

const markdown = fc
	.array(
		fc.oneof(
			fc.constantFrom("\n", "\n\n", "## ", "### ", "- ", "1. ", "3) ", "  - ", "> ", "```\n", "| a | b |\n|:-:|--:|\n| c | d |\n", "---\n"),
			fc.constantFrom("**", "*", "_", "`", "[^F0012]", "[^F0012][^F0013]", "B0001", "F0012", "[x](https://a.test/b)", "[x](/b/B0001)", "https://a.test/?q=1"),
			fc.constantFrom(
				"<script>alert(1)</script>",
				"<img src=x onerror=alert(1)>",
				'"',
				"'",
				"&",
				"<",
				">",
				"[x](javascript:alert(1))",
				'[x](https://a.test/"onmouseover="alert(1))',
				"\u0000N7\u0000",
			),
			fc.string({ maxLength: 12 }),
			placed,
		),
		{ maxLength: 40 },
	)
	.map((pieces) => pieces.join(""));

test("nothing a book contains becomes markup of its own", () => {
	fc.assert(
		fc.property(markdown, (source) => {
			for (const tag of renderChapter(source, media).match(/<[^>]*>?/g) ?? []) {
				expect(
					OWN_TAGS.some((own) => own.test(tag)),
					`unexpected tag ${tag}`,
				).toBe(true);
			}
		}),
		{ numRuns: 2000 },
	);
});

test("a preview is one line of the length asked for", () => {
	fc.assert(
		fc.property(markdown, fc.integer({ min: 1, max: 300 }), (source, length) => {
			const line = preview(source, length);
			expect(line).not.toMatch(/\n/);
			expect(line.length).toBeLessThanOrEqual(length + 1);
		}),
	);
});
