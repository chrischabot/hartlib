import { expect, test } from "vitest";
import { preview, renderChapter } from "../../src/reader/markdown";

const chapter = `Plus costs 19 dollars a month.[^F0012][^F0013] See B0003, F0044 and [the page](https://example.com/pricing?a=1&b=2).

#### Deeper first

A _quiet_ and **loud** line with \`code <b>\` and https://example.com/a/b.
continued on the next line.

## Then higher

1. First[^F0012]
   continued
2. Second
   - nested
   - again

3) Starts at three

> Quoted *words*
> over two lines
>
> and a second paragraph

| Plan | Price |
|:-:|--:|
| Plus | 19[^F0014] |
| Free | **0** |

\`\`\`
raw <script> & [^F0012]
\`\`\`

---

The end: [inside](/b/B0001), [not a link](javascript:alert(1)).
`;

test("a chapter renders as it did", async () => {
	await expect(`${renderChapter(chapter).replace(/(<\/(?:p|h\d|li|ul|ol|tr|div|pre|blockquote)>|<hr>)/g, "$1\n")}\n`).toMatchFileSnapshot(
		"__snapshots__/chapter.html",
	);
});

test("pictures stand where they are placed, side by side when their lines meet, and files are links", () => {
	const item = (id: string, kind: string, name: string) => ({
		id,
		kind,
		type: "x",
		name,
		width: kind === "image" ? 40 : null,
		height: kind === "image" ? 30 : null,
	});
	const media = new Map([item("M0001", "image", "a.png"), item("M0002", "image", "b.png"), item("M0003", "document", "plan.pdf")].map((m) => [m.id, m]));
	const plate = (id: string, name: string, said = "") =>
		`<figure class="plate"><a href="/media/${id}" data-m="${id}"><img src="/media/${id}/large" alt="${name}" width="40" height="30" loading="lazy" decoding="async"></a>${said}</figure>`;
	const text = "By day.\n![The oven](M0001)\n![](/media/M0002)\n\nThen:\n\n![](M0003)\n![Lost](M0004)\nInline ![x](M0001) is words.";
	expect(renderChapter(text, media)).toBe(
		`<p>By day.</p><div class="plates">${plate("M0001", "The oven", "<figcaption>The oven</figcaption>")}${plate("M0002", "b.png")}</div><p>Then:</p>` +
			'<div class="plates"><p class="file"><a href="/media/M0003" data-m="M0003">plan.pdf</a></p><p class="gone">A picture that stood here has been removed.</p></div>' +
			"<p>Inline ![x](M0001) is words.</p>",
	);
	expect(preview(text)).toBe("By day. Then: Inline !x is words.");
});

test("a line of links to other pages is left out of the preview", () => {
	const source = "[Game bible](/b/B0001/play) · [Camera and hands](/b/B0001/camera)\n\nSee [the plan](/b/B0002) before you start.";
	expect(preview(source)).toBe("See the plan before you start.");
});

test("its preview is its first words without markup", () => {
	expect(preview(chapter, 90)).toBe("Plus costs 19 dollars a month. See B0003, F0044 and the page. Deeper first A quiet and…");
});
