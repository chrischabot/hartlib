// Markdown as the books write it, rendered to HTML on the server so the browser downloads no parser.
// A run of footnotes such as [^F0012][^F0013] becomes one numbered note marker that opens those facts.
// Everything that comes from a book is escaped; only the tags made here are emitted.
import { EMBED, escapeHtml as esc } from "../text";

const NOTE_RUN = /(?:\s*\[\^F\d{4,}\])+/g;
// biome-ignore lint/suspicious/noControlCharactersInRegex: NUL is this file's own mark around a lifted footnote run.
const TOKEN = /(`[^`]+`|\u0000N\d+\u0000|\[[^\]]+\]\((?:https?:\/\/|\/)[^\s)]+\)|https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/g;

/** What the renderer has to know of a media item to show it. None of it ever changes, so a rendered chapter can be kept. */
interface Shown {
	id: string;
	kind: string;
	type: string;
	name: string;
	width: number | null;
	height: number | null;
}
export type Media = Map<string, Shown>;

interface Ctx {
	notes: string[][];
}

/** A media item among the words: a picture, a player, or the name of a file to open. */
function figure(item: Shown | undefined, caption: string, ctx: Ctx): string {
	if (!item) return '<p class="gone">A picture that stood here has been removed.</p>';
	const words = caption.trim();
	const said = words ? `<figcaption>${inline(words, ctx)}</figcaption>` : "";
	const file = `/media/${item.id}/file`;
	const name = esc(words || item.name);
	if (item.kind === "image") {
		const size = item.width && item.height ? ` width="${item.width}" height="${item.height}"` : "";
		return `<figure class="plate"><a href="/media/${item.id}" data-m="${item.id}"><img src="/media/${item.id}/large" alt="${name}"${size} loading="lazy" decoding="async"></a>${said}</figure>`;
	}
	// A moment in, because a recording often opens on black.
	if (item.kind === "video")
		return `<figure class="plate"><video src="${file}#t=0.1" aria-label="${name}" controls preload="metadata" playsinline></video>${said}</figure>`;
	if (item.kind === "audio") return `<figure class="plate"><audio src="${file}" aria-label="${name}" controls preload="none"></audio>${said}</figure>`;
	return `<p class="file"><a href="/media/${item.id}" data-m="${item.id}">${name}</a></p>`;
}

function inline(raw: string, ctx: Ctx): string {
	// Footnote runs are lifted out first so their brackets never reach the link pattern.
	const lifted = raw.replace(NOTE_RUN, (run) => {
		const ids = [...run.matchAll(/F\d{4,}/g)].map((m) => m[0]);
		ctx.notes.push(ids);
		return `\u0000N${ctx.notes.length - 1}\u0000`;
	});
	return lifted
		.split(TOKEN)
		.map((part, i) => {
			if (!(i % 2)) return prose(part);
			if (part.startsWith("`")) return `<code>${esc(part.slice(1, -1))}</code>`;
			if (part.startsWith("\u0000N")) {
				const n = Number(part.slice(2, -1));
				const ids = ctx.notes[n]!;
				return `<button type="button" class="fn" aria-haspopup="dialog" data-f="${ids.join(" ")}" aria-label="Note ${n + 1}, ${ids.length} ${ids.length === 1 ? "fact" : "facts"}">${n + 1}</button>`;
			}
			if (part.startsWith("[")) {
				const split = part.indexOf("](");
				const href = part.slice(split + 2, -1);
				const external = !href.startsWith("/");
				return `<a href="${esc(href)}"${external ? ' rel="noreferrer" target="_blank"' : ""}>${prose(part.slice(1, split))}</a>`;
			}
			const host = (() => {
				try {
					return new URL(part).host;
				} catch {
					return part;
				}
			})();
			return `<a href="${esc(part)}" rel="noreferrer" target="_blank">${esc(host)}</a>`;
		})
		.join("");
}

/** Plain text: emphasis, and library ids made into links to what they name. */
function prose(text: string): string {
	return esc(text)
		.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
		.replace(/(^|[\s(“"])\*([^*\s][^*]*?)\*(?=[\s).,;:!?”"]|$)/g, "$1<em>$2</em>")
		.replace(/(^|[\s(])_([^_\s][^_]*?)_(?=[\s).,;:!?]|$)/g, "$1<em>$2</em>")
		.replace(/\b(B\d{4,})\b/g, '<a class="ref" href="/b/$1">$1</a>')
		.replace(/\b(F\d{4,})\b/g, '<button type="button" class="ref" data-f="$1">$1</button>');
}

const LIST_ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;

function list(lines: string[], start: number, ctx: Ctx): [string, number] {
	const first = lines[start]!.match(LIST_ITEM)!;
	const indent = first[1]!.length;
	const ordered = /\d/.test(first[2]!);
	const items: string[] = [];
	let i = start;
	while (i < lines.length) {
		const line = lines[i]!;
		const m = line.match(LIST_ITEM);
		if (m && m[1]!.length === indent && /\d/.test(m[2]!) === ordered) {
			items.push(inline(m[3]!, ctx));
			i++;
			continue;
		}
		if (m && m[1]!.length > indent && items.length) {
			const [nested, next] = list(lines, i, ctx);
			items[items.length - 1] += nested;
			i = next;
			continue;
		}
		// A continuation line of the item above.
		if (!m && /^\s{2,}\S/.test(line) && items.length) {
			items[items.length - 1] += ` ${inline(line.trim(), ctx)}`;
			i++;
			continue;
		}
		break;
	}
	const startAt = ordered ? Number.parseInt(first[2]!, 10) : 1;
	const tag = ordered ? "ol" : "ul";
	return [`<${tag}${ordered && startAt !== 1 ? ` start="${startAt}"` : ""}>${items.map((t) => `<li>${t}</li>`).join("")}</${tag}>`, i];
}

const cells = (row: string): string[] =>
	row
		.trim()
		.replace(/^\|/, "")
		.replace(/\|$/, "")
		.split("|")
		.map((c) => c.trim());

/** A chapter body, or a Markdown document, to HTML. Headings start at h2, because the title is the page's h1. */
export function renderChapter(source: string, media: Media = new Map()): string {
	const ctx: Ctx = { notes: [] };
	const out: string[] = [];
	// NUL marks a lifted footnote run in inline, so one in the book's own text goes.
	// biome-ignore lint/suspicious/noControlCharactersInRegex: see above.
	const lines = source.replace(/[\r\u0000]/g, "").split("\n");
	// Headings are renumbered in the order their depths appear, so a chapter that starts at ### still reads h2, h3 and never skips a level.
	const depths = [...new Set(lines.filter((l) => /^#{1,6}\s/.test(l) && !/^\s*```/.test(l)).map((l) => l.match(/^#+/)![0].length))].sort();
	const level = (hashes: number): number => Math.min(2 + depths.indexOf(hashes), 6);
	let i = 0;
	while (i < lines.length) {
		const line = lines[i]!;
		if (!line.trim()) {
			i++;
			continue;
		}
		if (/^\s*```/.test(line)) {
			const code: string[] = [];
			i++;
			while (i < lines.length && !/^\s*```/.test(lines[i]!)) code.push(lines[i++]!);
			i++;
			out.push(`<pre><code>${esc(code.join("\n"))}</code></pre>`);
			continue;
		}
		// Pictures on lines that follow one another stand side by side.
		if (EMBED.test(line)) {
			const row: string[] = [];
			for (let placed = line.match(EMBED); placed; placed = lines[++i]?.match(EMBED) ?? null) row.push(figure(media.get(placed[2]!), placed[1]!, ctx));
			out.push(row.length > 1 ? `<div class="plates">${row.join("")}</div>` : row[0]!);
			continue;
		}
		const heading = line.match(/^(#{1,6})\s+(.*)$/);
		if (heading) {
			const h = level(heading[1]!.length);
			out.push(`<h${h}>${inline(heading[2]!, ctx)}</h${h}>`);
			i++;
			continue;
		}
		if (/^\s*([-*_])\s*\1\s*\1[\s\-*_]*$/.test(line)) {
			out.push("<hr>");
			i++;
			continue;
		}
		if (line.trim().startsWith("|") && /^\s*\|?[\s:|-]+\|?\s*$/.test(lines[i + 1] ?? "") && (lines[i + 1] ?? "").includes("-")) {
			const head = cells(line);
			const align = cells(lines[i + 1]!).map((c) => (c.startsWith(":") && c.endsWith(":") ? "center" : c.endsWith(":") ? "right" : ""));
			i += 2;
			const rows: string[] = [];
			while (i < lines.length && lines[i]!.trim().startsWith("|")) {
				rows.push(
					`<tr>${cells(lines[i++]!)
						.map((c, k) => `<td${align[k] ? ` style="text-align:${align[k]}"` : ""}>${inline(c, ctx)}</td>`)
						.join("")}</tr>`,
				);
			}
			out.push(
				`<div class="table"><table><thead><tr>${head.map((c, k) => `<th${align[k] ? ` style="text-align:${align[k]}"` : ""}>${inline(c, ctx)}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`,
			);
			continue;
		}
		if (LIST_ITEM.test(line)) {
			const [html, next] = list(lines, i, ctx);
			out.push(html);
			i = next;
			continue;
		}
		if (line.startsWith(">")) {
			const quote: string[] = [];
			while (i < lines.length && lines[i]!.startsWith(">")) quote.push(lines[i++]!.replace(/^>\s?/, ""));
			out.push(
				`<blockquote>${quote
					.join("\n")
					.split(/\n\s*\n/)
					.map((p) => `<p>${inline(p.replace(/\n/g, " "), ctx)}</p>`)
					.join("")}</blockquote>`,
			);
			continue;
		}
		const para: string[] = [];
		while (
			i < lines.length &&
			lines[i]!.trim() &&
			!/^(#{1,6}\s|\s*```|>)/.test(lines[i]!) &&
			!LIST_ITEM.test(lines[i]!) &&
			!EMBED.test(lines[i]!) &&
			!(lines[i]!.trim().startsWith("|") && para.length)
		) {
			para.push(lines[i++]!.trim());
		}
		if (!para.length) para.push(lines[i++]!.trim());
		out.push(`<p>${inline(para.join(" "), ctx)}</p>`);
	}
	return out.join("");
}

/** The first words of a chapter as plain text, for the list's preview line. */
export function preview(source: string, length = 220): string {
	const text = source
		.replace(/```[\s\S]*?```/g, " ")
		.replace(/^\s*\|.*$/gm, " ")
		.replace(/^#{1,6}\s+/gm, "")
		.replace(NOTE_RUN, "")
		// A line of links to other pages says nothing of this one.
		.replace(/^(?:[\s·|•,/–—-]*\[[^\]]+\]\([^)]+\))+[\s·|•,/–—-]*$/gm, " ")
		.replace(/^\s*!\[[^\]]*\]\([^)]+\)\s*$/gm, " ")
		.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
		.replace(/^\s*>\s?/gm, "")
		.replace(/[*_`]/g, "")
		.replace(/^\s*([-+]|\d+[.)])\s+/gm, "")
		.replace(/\s+/g, " ")
		.trim();
	return text.length > length ? `${text.slice(0, length).replace(/\s+\S*$/, "")}…` : text;
}
