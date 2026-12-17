// What kind of thing a file is, told by its name and then by the type it was sent with.

export const MEDIA_KINDS = ["image", "document", "presentation", "spreadsheet", "video", "audio", "other"] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];

export const PDF = "application/pdf";
const OFFICE = "application/vnd.openxmlformats-officedocument";
export const DOCX = `${OFFICE}.wordprocessingml.document`;
export const PPTX = `${OFFICE}.presentationml.presentation`;
export const XLSX = `${OFFICE}.spreadsheetml.sheet`;

const TYPES: Record<string, string> = {
	png: "image/png",
	jpg: "image/jpeg",
	jpeg: "image/jpeg",
	webp: "image/webp",
	gif: "image/gif",
	avif: "image/avif",
	heic: "image/heic",
	heif: "image/heif",
	svg: "image/svg+xml",
	tif: "image/tiff",
	tiff: "image/tiff",
	bmp: "image/bmp",
	pdf: PDF,
	docx: DOCX,
	pptx: PPTX,
	xlsx: XLSX,
	doc: "application/msword",
	ppt: "application/vnd.ms-powerpoint",
	xls: "application/vnd.ms-excel",
	odt: "application/vnd.oasis.opendocument.text",
	odp: "application/vnd.oasis.opendocument.presentation",
	ods: "application/vnd.oasis.opendocument.spreadsheet",
	pages: "application/vnd.apple.pages",
	key: "application/vnd.apple.keynote",
	numbers: "application/vnd.apple.numbers",
	rtf: "application/rtf",
	md: "text/markdown",
	markdown: "text/markdown",
	txt: "text/plain",
	csv: "text/csv",
	tsv: "text/tab-separated-values",
	json: "application/json",
	yaml: "application/yaml",
	yml: "application/yaml",
	xml: "application/xml",
	html: "text/html",
	htm: "text/html",
	mp4: "video/mp4",
	m4v: "video/mp4",
	mov: "video/quicktime",
	webm: "video/webm",
	mp3: "audio/mpeg",
	m4a: "audio/mp4",
	wav: "audio/wav",
	ogg: "audio/ogg",
	flac: "audio/flac",
	glb: "model/gltf-binary",
	zip: "application/zip",
};

/** A type without its parameters, in lower case. */
export const bareType = (type: string | null | undefined): string => (type ?? "").split(";")[0]!.trim().toLowerCase();

/** The name decides, because a command line sends every file as the same type; the type sent stands for a name that says nothing. */
export function typeOf(name: string, sent?: string | null): string {
	const extension = name.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase() ?? "";
	return TYPES[extension] ?? (/^[a-z]+\/[a-z0-9.+-]+$/.test(bareType(sent)) ? bareType(sent) : "application/octet-stream");
}

export function kindOf(type: string): MediaKind {
	const [family] = type.split("/");
	if (family === "image" || family === "video" || family === "audio") return family;
	if (/presentation|powerpoint|keynote/.test(type)) return "presentation";
	if (/spreadsheet|excel|numbers|csv|tab-separated/.test(type)) return "spreadsheet";
	if (family === "text" || type === PDF || /word|opendocument\.text|pages|rtf|json|yaml|xml/.test(type)) return "document";
	return "other";
}

/** Pictures every browser and every model can open as they are. */
export const WEB_IMAGE = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);

export const isPlainText = (type: string): boolean => type.startsWith("text/") || /^application\/(json|yaml|xml)$/.test(type);
