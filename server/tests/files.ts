// Small real files, made here so that what is in each can be read beside the test that uses it.
import { crc32, deflateRawSync, deflateSync } from "node:zlib";

const bytes = (data: Buffer): Uint8Array<ArrayBuffer> => new Uint8Array(data);
const uint32 = (n: number): Buffer => {
	const out = Buffer.alloc(4);
	out.writeUInt32BE(n);
	return out;
};

/** A picture of one colour. */
export function png(width: number, height: number, [r, g, b]: [number, number, number] = [180, 90, 40]): Uint8Array<ArrayBuffer> {
	const chunk = (type: string, data: Buffer): Buffer => {
		const body = Buffer.concat([Buffer.from(type), data]);
		return Buffer.concat([uint32(data.length), body, uint32(crc32(body))]);
	};
	const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3, Buffer.from([r, g, b]))]);
	return bytes(
		Buffer.concat([
			Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
			chunk("IHDR", Buffer.concat([uint32(width), uint32(height), Buffer.from([8, 2, 0, 0, 0])])),
			chunk("IDAT", deflateSync(Buffer.concat(Array.from({ length: height }, () => row)))),
			chunk("IEND", Buffer.alloc(0)),
		]),
	);
}

/** An archive as Office writes one. Every other file is stored without packing, since a reader must open both. */
export function zip(files: Record<string, string>): Uint8Array<ArrayBuffer> {
	const local: Buffer[] = [];
	const directory: Buffer[] = [];
	let at = 0;
	for (const [i, [name, text]] of Object.entries(files).entries()) {
		const plain = Buffer.from(text);
		const packed = i % 2 ? plain : deflateRawSync(plain);
		const shared = Buffer.alloc(26);
		shared.writeUInt16LE(20, 0);
		shared.writeUInt16LE(i % 2 ? 0 : 8, 4);
		shared.writeUInt32LE(crc32(plain), 10);
		shared.writeUInt32LE(packed.length, 14);
		shared.writeUInt32LE(plain.length, 18);
		shared.writeUInt16LE(Buffer.byteLength(name), 22);
		const tail = Buffer.alloc(14);
		tail.writeUInt32LE(at, 10);
		const entry = Buffer.concat([Buffer.from("PK\x03\x04"), shared, Buffer.from(name), packed]);
		local.push(entry);
		directory.push(Buffer.concat([Buffer.from("PK\x01\x02\x14\x00"), shared, tail, Buffer.from(name)]));
		at += entry.length;
	}
	const listed = Buffer.concat(directory);
	const end = Buffer.alloc(22);
	end.write("PK\x05\x06", "latin1");
	end.writeUInt16LE(directory.length, 8);
	end.writeUInt16LE(directory.length, 10);
	end.writeUInt32LE(listed.length, 12);
	end.writeUInt32LE(at, 16);
	return bytes(Buffer.concat([...local, listed, end]));
}

const relation = (id: string, target: string): string => `<Relationship Id="${id}" Type="x" Target="${target}"/>`;
const relations = (...list: string[]): string => `<?xml version="1.0"?><Relationships>${list.join("")}</Relationships>`;

export const word = (body: string): Uint8Array<ArrayBuffer> =>
	zip({ "[Content_Types].xml": "<Types/>", "word/document.xml": `<?xml version="1.0"?><w:document xmlns:w="w"><w:body>${body}</w:body></w:document>` });

/** Two slides, kept in the archive in the opposite order to the one they are shown in. */
export const slides = (): Uint8Array<ArrayBuffer> => {
	const shape = (type: string, ...lines: string[]): string =>
		`<p:sp><p:nvSpPr><p:nvPr><p:ph type="${type}"/></p:nvPr></p:nvSpPr><p:txBody>${lines.map((line) => `<a:p><a:r><a:t>${line}</a:t></a:r></a:p>`).join("")}</p:txBody></p:sp>`;
	return zip({
		"ppt/presentation.xml":
			'<p:presentation xmlns:r="r"><p:sldIdLst><p:sldId id="256" r:id="rId9"/><p:sldId id="257" r:id="rId3"/></p:sldIdLst></p:presentation>',
		"ppt/_rels/presentation.xml.rels": relations(relation("rId3", "slides/slide1.xml"), relation("rId9", "slides/slide2.xml")),
		"ppt/slides/slide1.xml": `<p:sld>${shape("title", "Harbour")}${shape("body", "Fog at dawn")}</p:sld>`,
		"ppt/slides/slide2.xml": `<p:sld>${shape("ctrTitle", "Art direction")}${shape("body", "Salt &amp; rust", "Low sun")}</p:sld>`,
		"ppt/slides/_rels/slide2.xml.rels": relations(relation("rId1", "../notesSlides/notesSlide1.xml")),
		"ppt/notesSlides/notesSlide1.xml": `<p:notes>${shape("body", "Say why the sun is low.")}${shape("sldNum", "1")}</p:notes>`,
	});
};

const CREATURES =
	'<row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="inlineStr"><is><t>Hit points</t></is></c></row><row r="2"><c r="A2" t="s"><v>1</v></c><c r="C2"><v>12</v></c></row>';
export const workbook = (rows = CREATURES): Uint8Array<ArrayBuffer> =>
	zip({
		"xl/workbook.xml": '<workbook xmlns:r="r"><sheets><sheet name="Creatures" sheetId="1" r:id="rId1"/></sheets></workbook>',
		"xl/_rels/workbook.xml.rels": relations(relation("rId1", "/xl/worksheets/sheet1.xml")),
		"xl/sharedStrings.xml": "<sst><si><t>Name</t></si><si><r><t>Reed</t></r><r><t>moth</t></r></si></sst>",
		"xl/worksheets/sheet1.xml": `<worksheet><sheetData>${rows}</sheetData></worksheet>`,
	});

/** One page per line of text. A page given nothing is blank, as every page of a scan is to a reader of words. */
export function pdf(...pages: string[]): Uint8Array<ArrayBuffer> {
	const objects = [
		"<< /Type /Catalog /Pages 2 0 R >>",
		`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${4 + i * 2} 0 R`).join(" ")}] >>`,
		"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
		...pages.flatMap((line, i) => {
			const drawn = line ? `BT /F1 18 Tf 40 700 Td (${line}) Tj ET` : "";
			return [
				`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${5 + i * 2} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`,
				`<< /Length ${drawn.length} >>\nstream\n${drawn}\nendstream`,
			];
		}),
	];
	let out = "%PDF-1.4\n";
	const places = objects.map((object, i) => {
		const at = out.length;
		out += `${i + 1} 0 obj\n${object}\nendobj\n`;
		return `${String(at).padStart(10, "0")} 00000 n \n`;
	});
	const table = out.length;
	out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${places.join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF\n`;
	return bytes(Buffer.from(out, "latin1"));
}
