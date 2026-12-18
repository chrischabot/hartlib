// The words in a document, so that it can be searched, read and quoted: a PDF page by page, a Word file, a slide deck
// or a workbook as Markdown, a web page or a plain text as it is. How a document looks is for the file itself.
import { DOCX, isPlainText, PDF, PPTX, XLSX } from "./file-types";
import { decodeEntities, htmlToText } from "./text";

/** What the files read out of one Office document may unpack to, together. A small archive can be made to hold far more than it weighs, and the Worker has 128 MB for everything it is doing. */
const UNPACKED_LIMIT = 30_000_000;
const SHEET_ROWS = 5000;

/** Whether documentText can read this type. */
export const hasWords = (type: string): boolean => [PDF, DOCX, PPTX, XLSX].includes(type) || isPlainText(type);

/** Throws when the file is damaged or locked. An empty answer is a document without words, such as a scan. A caller with no more use for the bytes says that they are spent, and a PDF is then not copied. */
export async function documentText(bytes: ArrayBuffer, type: string, spent = false): Promise<string> {
	const text = await read(bytes, type, spent);
	// The database keeps no text past a NUL.
	return text.replaceAll("\u0000", "").trim();
}

async function read(bytes: ArrayBuffer, type: string, spent: boolean): Promise<string> {
	// The PDF reader takes the buffer it is given for itself.
	if (type === PDF) return pdfText(spent ? bytes : bytes.slice(0));
	if (type === DOCX) return wordText(await unzip(bytes));
	if (type === PPTX) return slidesText(await unzip(bytes));
	if (type === XLSX) return workbookText(await unzip(bytes));
	const decoded = new TextDecoder().decode(bytes);
	return type === "text/html" ? htmlToText(decoded) : decoded;
}

async function pdfText(bytes: ArrayBuffer): Promise<string> {
	// Loaded when the first PDF arrives, because it is larger than the rest of the Worker.
	const { extractText, getDocumentProxy } = await import("unpdf");
	const { text } = await extractText(await getDocumentProxy(new Uint8Array(bytes)));
	if (!text.some((page) => page.trim())) return "";
	return text.map((page, i) => `[page ${i + 1}]\n${page.trim()}`).join("\n\n");
}

// --- Office files: XML in a zip archive

type Archive = (name: string) => Promise<string>;

/** Opens the archive by its directory, and unpacks a file in it only when that file is asked for. A missing one is empty. */
async function unzip(buffer: ArrayBuffer): Promise<Archive> {
	const bytes = new Uint8Array(buffer);
	const view = new DataView(buffer);
	let end = bytes.length - 22;
	while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
	if (end < 0) throw new Error("it is not a complete Office file");
	const files = new Map<string, { method: number; size: number; at: number }>();
	let at = view.getUint32(end + 16, true);
	for (let left = view.getUint16(end + 10, true); left > 0; left--) {
		const [name, extra, comment] = [28, 30, 32].map((field) => view.getUint16(at + field, true)) as [number, number, number];
		files.set(new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + name)), {
			method: view.getUint16(at + 10, true),
			size: view.getUint32(at + 20, true),
			at: view.getUint32(at + 42, true),
		});
		at += 46 + name + extra + comment;
	}
	let unpacked = 0;
	return async (name) => {
		const file = files.get(name);
		if (!file) return "";
		const start = file.at + 30 + view.getUint16(file.at + 26, true) + view.getUint16(file.at + 28, true);
		const packed = bytes.slice(start, start + file.size);
		if (file.method === 0) return new TextDecoder().decode(packed);
		if (file.method !== 8) throw new Error("it is packed in a way the library cannot open");
		const decoder = new TextDecoder();
		const reader = new Blob([packed]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
		let text = "";
		for (;;) {
			const { done, value } = await reader.read();
			if (done) return text + decoder.decode();
			unpacked += value.byteLength;
			if (unpacked > UNPACKED_LIMIT) throw new Error("it unpacks to more than the library will read");
			text += decoder.decode(value, { stream: true });
		}
	};
}

/** The patterns that find an attribute, each made once: a workbook asks for two in every cell. */
const patterns = new Map<string, RegExp>();
const attribute = (attributes: string, name: string): string | undefined => {
	const pattern = patterns.get(name) ?? new RegExp(`(?:^|[\\s:])${name}="([^"]*)"`);
	patterns.set(name, pattern);
	const found = attributes.match(pattern)?.[1];
	return found === undefined ? undefined : decodeEntities(found);
};

type Handlers = { open?: (name: string, attributes: string) => void; close?: (name: string) => void; text?: (text: string) => void };

/** Goes through an XML text in order, naming elements without their namespace prefix. */
function walk(xml: string, on: Handlers): void {
	for (const [, closing, name, attributes, empty, text] of xml.matchAll(/<(\/?)(?:[\w.-]+:)?([\w.-]+)((?:\s[^<>]*?)?)(\/?)>|([^<]+)/g)) {
		if (text !== undefined) on.text?.(decodeEntities(text));
		else if (closing) on.close?.(name!);
		else {
			on.open?.(name!, attributes ?? "");
			if (empty) on.close?.(name!);
		}
	}
}

/** Where each of a part's relations points, by id, as a path in the archive. */
function relations(xml: string, folder: string): Map<string, string> {
	const found = new Map<string, string>();
	walk(xml, {
		open: (name, attributes) => {
			const target = attribute(attributes, "Target");
			if (name !== "Relationship" || !target) return;
			found.set(attribute(attributes, "Id") ?? "", new URL(target, `https://archive/${folder}/`).pathname.slice(1));
		},
	});
	return found;
}

/** The first rows of a text laid out with commas or tabs between its cells. A cell in quotation marks may hold either, and line breaks. */
export function gridRows(text: string, between: string, most: number): string[][] {
	const rows: string[][] = [];
	let row: string[] = [];
	let cell = "";
	let quoted = false;
	for (let i = 0; i < text.length && rows.length < most; i++) {
		const c = text[i]!;
		if (quoted) {
			if (c !== '"') cell += c;
			else if (text[i + 1] === '"') cell += text[i++];
			else quoted = false;
		} else if (c === '"' && !cell && between === ",") quoted = true;
		else if (c === between) {
			row.push(cell);
			cell = "";
		} else if (c === "\n") {
			rows.push([...row, cell]);
			row = [];
			cell = "";
		} else if (c !== "\r") cell += c;
	}
	if ((cell || row.length) && rows.length < most) rows.push([...row, cell]);
	return rows.filter((cells) => cells.some(Boolean));
}

export function table(rows: string[][]): string {
	const width = Math.max(0, ...rows.map((row) => row.length));
	if (!width) return "";
	const line = (row: string[]): string =>
		`| ${Array.from({ length: width }, (_, i) => (row[i] ?? "").replace(/\s+/g, " ").replaceAll("|", "/").trim()).join(" | ")} |`;
	return [line(rows[0]!), `|${"---|".repeat(width)}`, ...rows.slice(1).map(line)].join("\n");
}

/** The paragraphs and tables of a Word body or a slide, which mark text up the same way, as Markdown blocks. */
function blocks(xml: string): Array<{ text: string; title: boolean }> {
	const out: Array<{ text: string; title: boolean }> = [];
	let line = "";
	let prefix = "";
	let words = false;
	let title = false;
	let alternative = 0;
	let depth = 0;
	let rows: string[][] = [];
	let cell: string[] = [];
	walk(xml, {
		open: (name, attributes) => {
			if (name === "Fallback") alternative++;
			else if (name === "sp") title = false;
			else if (name === "ph") title = /^(ctrT|t)itle$/.test(attribute(attributes, "type") ?? "");
			else if (name === "p") {
				line = "";
				prefix = "";
			} else if (name === "t") words = true;
			else if (name === "tab" || name === "br") line += " ";
			else if (name === "numPr") prefix ||= "- ";
			else if (name === "pStyle") {
				const style = attribute(attributes, "val") ?? "";
				const level = style === "Title" ? 1 : Number(style.match(/^Heading([1-5])$/i)?.[1] ?? 0);
				if (level) prefix = `${"#".repeat(level)} `;
			} else if (name === "tbl" && depth++ === 0) rows = [];
			else if (name === "tr" && depth === 1) rows.push([]);
			else if (name === "tc" && depth === 1) cell = [];
		},
		text: (text) => {
			if (words && !alternative) line += text;
		},
		close: (name) => {
			if (name === "Fallback") alternative--;
			else if (name === "t") words = false;
			else if (name === "p" && line.trim()) {
				if (depth) cell.push(line.trim());
				else out.push({ text: prefix + line.trim(), title });
				line = "";
			} else if (name === "tc" && depth === 1) rows.at(-1)?.push(cell.join(" "));
			else if (name === "tbl" && --depth === 0) out.push({ text: table(rows), title: false });
		},
	});
	return out.filter((block) => block.text);
}

/** Blocks a blank line apart, with the items of one list together. */
const joined = (list: string[]): string =>
	list.reduce((all, block, i) => all + (i && list[i - 1]!.startsWith("- ") && block.startsWith("- ") ? "\n" : "\n\n") + block, "").trim();

const wordText = async (archive: Archive): Promise<string> => joined(blocks(await archive("word/document.xml")).map((block) => block.text));

async function slidesText(archive: Archive): Promise<string> {
	const targets = relations(await archive("ppt/_rels/presentation.xml.rels"), "ppt");
	const slides: string[] = [];
	walk(await archive("ppt/presentation.xml"), {
		open: (name, attributes) => {
			// The id that names the slide is the one in the relations' namespace, not the slide's own number.
			const target = name === "sldId" && targets.get(attributes.match(/\w+:id="([^"]+)"/)?.[1] ?? "");
			if (target) slides.push(target);
		},
	});
	const out: string[] = [];
	for (const [i, path] of slides.entries()) {
		const all = blocks(await archive(path));
		const title = all
			.filter((block) => block.title)
			.map((block) => block.text)
			.join(" ");
		out.push(`## Slide ${i + 1}${title ? `: ${title}` : ""}`, ...all.filter((block) => !block.title).map((block) => block.text));
		const folder = path.slice(0, path.lastIndexOf("/"));
		const related = relations(await archive(`${folder}/_rels/${path.slice(folder.length + 1)}.rels`), folder);
		const notes = [...related.values()].find((target) => target.includes("notesSlide"));
		// A notes page also holds a picture of the slide and its number, which is a paragraph of digits.
		const said = notes ? blocks(await archive(notes)).filter((block) => !/^\d+$/.test(block.text)) : [];
		if (said.length) out.push(`Notes: ${said.map((block) => block.text).join(" ")}`);
	}
	return joined(out);
}

async function workbookText(archive: Archive): Promise<string> {
	const shared: string[] = [];
	let item = "";
	let words = false;
	let reading = 0;
	walk(await archive("xl/sharedStrings.xml"), {
		open: (name) => {
			if (name === "si") item = "";
			else if (name === "rPh") reading++;
			else if (name === "t") words = true;
		},
		// rPh is how a Japanese word is pronounced, printed above it.
		text: (text) => {
			if (words && !reading) item += text;
		},
		close: (name) => {
			if (name === "si") shared.push(item);
			else if (name === "rPh") reading--;
			else if (name === "t") words = false;
		},
	});
	const targets = relations(await archive("xl/_rels/workbook.xml.rels"), "xl");
	const sheets: Array<{ name: string; path: string }> = [];
	walk(await archive("xl/workbook.xml"), {
		open: (name, attributes) => {
			const path = name === "sheet" && targets.get(attributes.match(/\w+:id="([^"]+)"/)?.[1] ?? "");
			if (path) sheets.push({ name: attribute(attributes, "name") ?? "Sheet", path });
		},
	});
	const out: string[] = [];
	for (const sheet of sheets) {
		const { rows, more } = sheetRows(await archive(sheet.path), shared);
		out.push(`## ${sheet.name}`, table(rows));
		if (more) out.push(`${more} more rows are in the file.`);
	}
	return joined(out.filter(Boolean));
}

/** The rows of a sheet that have something in them, as far as they are kept, and how many more there are. */
function sheetRows(xml: string, shared: string[]): { rows: string[][]; more: number } {
	const rows: string[][] = [];
	let more = 0;
	let row: string[] = [];
	let filled = false;
	let column = 0;
	let type = "";
	let value = "";
	let inValue = false;
	walk(xml, {
		open: (name, attributes) => {
			if (name === "row") {
				row = [];
				filled = false;
			} else if (name === "c") {
				value = "";
				if (rows.length === SHEET_ROWS) return;
				// "AB12" is column 28. Empty cells are left out of the file, so the place comes from the name.
				const letters = attribute(attributes, "r")?.match(/^[A-Z]+/)?.[0];
				column = letters ? [...letters].reduce((n, letter) => n * 26 + letter.charCodeAt(0) - 64, 0) - 1 : row.length;
				type = attribute(attributes, "t") ?? "";
			} else if (name === "v" || name === "t") inValue = true;
		},
		text: (text) => {
			if (inValue) value += text;
		},
		close: (name) => {
			if (name === "v" || name === "t") inValue = false;
			else if (name === "c" && value) {
				filled = true;
				if (rows.length < SHEET_ROWS && column < 200) row[column] = type === "s" ? (shared[Number(value)] ?? "") : value;
			} else if (name === "row" && filled) {
				// A row written past its first columns has holes, which the table prints as empty cells.
				if (rows.length === SHEET_ROWS) more++;
				else if (row.length) rows.push(row);
			}
		},
	});
	return { rows, more };
}
