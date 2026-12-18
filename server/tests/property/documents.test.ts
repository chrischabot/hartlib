import fc from "fast-check";
import { expect, test } from "vitest";
import { documentText, gridRows } from "../../src/documents";
import { DOCX, kindOf, PDF, PPTX, typeOf, XLSX } from "../../src/file-types";
import { pdf, slides, word, workbook, zip } from "../files";

const read = (bytes: Uint8Array<ArrayBuffer>, type: string) => documentText(bytes.buffer, type);

test("a PDF is read page by page, and one without words is empty", async () => {
	expect(await read(pdf("The lamp is brass.", "The door is oak."), PDF)).toBe("[page 1]\nThe lamp is brass.\n\n[page 2]\nThe door is oak.");
	expect(await read(pdf("", ""), PDF)).toBe("");
});

test("a data file is read cell by cell, whatever its cells hold, and no further than asked", () => {
	const cell = fc.string({ maxLength: 12 }).map((text) => text.replaceAll("\r", ""));
	fc.assert(
		fc.property(fc.array(fc.array(cell, { minLength: 2, maxLength: 4 }), { maxLength: 8 }), (rows) => {
			const written = rows.map((row) => row.map((text) => `"${text.replaceAll('"', '""')}"`).join(",")).join("\r\n");
			expect(gridRows(written, ",", 100)).toEqual(rows.filter((row) => row.some(Boolean)));
		}),
	);
	expect(gridRows('name\tnote\nMara\tsays "no"\n\nBrann\t', "\t", 100)).toEqual([
		["name", "note"],
		["Mara", 'says "no"'],
		["Brann", ""],
	]);
	expect(gridRows("a,b\n1,2\n3,4", ",", 2)).toEqual([
		["a", "b"],
		["1", "2"],
	]);
});

test("a Word file keeps its headings, lists and tables", async () => {
	const p = (text: string, how = "") => `<w:p><w:pPr>${how}</w:pPr><w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
	const cell = (text: string) => `<w:tc>${p(text)}</w:tc>`;
	const file = word(
		p("The bakery", '<w:pStyle w:val="Heading2"/>') +
			'<w:p><w:r><w:t xml:space="preserve">Mara </w:t></w:r><w:r><w:t>opens at five &amp; sweeps.</w:t></w:r></w:p>' +
			p("Flour", "<w:numPr/>") +
			p("Salt", "<w:numPr/>") +
			`<w:tbl><w:tr>${cell("Loaf")}${cell("Price")}</w:tr><w:tr>${cell("Rye")}${cell("2 | 3")}</w:tr></w:tbl>` +
			"<w:p><w:r><w:t>Seen</w:t></w:r><mc:AlternateContent><mc:Fallback><w:t> twice</w:t></mc:Fallback></mc:AlternateContent></w:p>",
	);
	expect(await read(file, DOCX)).toBe(
		"## The bakery\n\nMara opens at five & sweeps.\n\n- Flour\n- Salt\n\n| Loaf | Price |\n|---|---|\n| Rye | 2 / 3 |\n\nSeen",
	);
});

test("slides come in the order they are shown, with their titles and what the speaker notes", async () => {
	expect(await read(slides(), PPTX)).toBe(
		"## Slide 1: Art direction\n\nSalt & rust\n\nLow sun\n\nNotes: Say why the sun is low.\n\n## Slide 2: Harbour\n\nFog at dawn",
	);
});

test("a workbook's sheets are tables, with empty cells in their places", async () => {
	expect(await read(workbook(), XLSX)).toBe("## Creatures\n\n| Name |  | Hit points |\n|---|---|---|\n| Reedmoth |  | 12 |");
});

test("of a long sheet the first rows are kept and the rest counted", async () => {
	const rows = Array.from({ length: 5203 }, (_, i) => `<row r="${i + 1}"><c r="A${i + 1}"><v>${i}</v></c></row>`).join("");
	const file = workbook(`${rows}<row r="9999"><c r="A9999"/></row>`);
	const text = await read(file, XLSX);
	expect(text).toContain("| 4999 |");
	expect(text).not.toContain("| 5000 |");
	expect(text).toContain("203 more rows are in the file.");
});

test("a damaged file says so, and a file that unpacks without end is not followed", async () => {
	await expect(read(slides().slice(0, 300), PPTX)).rejects.toThrow("not a complete Office file");
	await expect(read(pdf("x").slice(0, 40), PDF)).rejects.toThrow();
	await expect(read(zip({ "word/document.xml": " ".repeat(31_000_000) }), DOCX)).rejects.toThrow("unpacks to more");
});

test.each([
	["mara.PNG", "application/octet-stream", "image/png", "image"],
	["deck.pptx", "", PPTX, "presentation"],
	["bible.md", null, "text/markdown", "document"],
	["loot.csv", null, "text/csv", "spreadsheet"],
	["scan.pdf", null, PDF, "document"],
	["theme.mp3", null, "audio/mpeg", "audio"],
	["reedmoth.glb", null, "model/gltf-binary", "other"],
	["untitled", "image/webp; q=1", "image/webp", "image"],
	["untitled", "<script>", "application/octet-stream", "other"],
])("%s sent as %j is %s", (name, sent, type, kind) => {
	expect(typeOf(name, sent)).toBe(type);
	expect(kindOf(type)).toBe(kind);
});
