#!/usr/bin/env node
// Mechanical prose checks on a finished piece. It changes nothing; it reports.
//
//   node check.mjs draft.md [--max-title 90] [--book] [--chapter]
//
// --book is for books filed in the Hartlib library. A date there is evidence, so absolute dates pass and
// only the writer's own chronology ("a week later", "last month") is an error. Quoted passages and
// blockquotes are verbatim evidence, so dash and style checks skip them.
// --chapter checks one chapter of a study, which has no "# Title" line.
//
// ERROR lines must be fixed. WARN lines are prompts to reread the sentence, not automatic faults:
// a word like "silently" is often exactly right.
import fs from "node:fs";

const args = process.argv.slice(2);
let maxTitle = 90;
let book = false;
let chapter = false;
const files = [];
for (let i = 0; i < args.length; i++) {
	if (args[i] === "--max-title") maxTitle = Number(args[++i]);
	else if (args[i] === "--book") book = true;
	else if (args[i] === "--chapter") chapter = true;
	else files.push(args[i]);
}
if (!files.length) {
	console.error("usage: check.mjs draft.md [--max-title 90] [--book] [--chapter]");
	process.exit(2);
}

const month = "January|February|March|April|May|June|July|August|September|October|November|December";
const dateRe = new RegExp(
	`\\b(${month}) (\\d{1,2}|20\\d\\d)\\b|\\bin (${month})\\b|\\b20[2-3]\\d\\b|\\b(a|one|two|three) (week|month|year)s? later\\b|\\b(last|this) (week|month|year)\\b`,
);
const relDateRe = /\b(a|one|two|three) (week|month|year)s? later\b|\b(last|this) (week|month|year)\b/i;
const dashRe = /—|\s–\s|\s--\s/;
const chatbotRe =
	/\b(?:i hope this helps\b|great question!|certainly!|of course!|you'?re absolutely right\b|would you like me to\b|let me know if you'?d like\b)/i;

const tells = [
	// Staging, contrasts, run-ups, closers
	[/\bit turns out\b/i, "announcing phrase"],
	[/\bthe interesting part\b/i, "announcing phrase"],
	[/\bthis is where\b/i, "announcing phrase"],
	[/\bhere'?s the thing\b/i, "announcing phrase"],
	[
		/\b(?:let'?s dive\b|let'?s explore\b|let'?s break this down\b|here'?s what you need to know\b|without further ado\b|the thing is\b|let'?s be honest\b|real talk\b|honestly\?)/i,
		"staged run-up",
	],
	[
		/\bthe (hard|easy|new|slow|tricky|real|expensive|best|worst|surprising|important) part (is|of|that)\b|\bthe part (that doesn'?t|worth sharing)\b/i,
		"vague 'the part' stand-in",
	],
	[/\bnot (just|only|merely)\b/i, "contrast frame"],
	[/\bisn'?t (just |merely |simply )?(a|an|about)\b[^.]{0,60}[,;] it'?s\b/i, "arguing against a position nobody took"],
	[/\b(does not|doesn'?t|is not|isn'?t) mean\b[^.\n]{0,80}\.\s+(It|That|This) (means|is)\b/i, "split-sentence contrast"],
	[/,\s+no [a-z-]{3,20}(?:\s+[a-z-]{3,20})?\./i, "clipped negative tail"],
	[
		/\b(this isn'?t (mainly )?about|i'?m not saying|to be clear|don'?t get me wrong|this is not to say|a tempting approach|one might be tempted|an obvious approach|you might think|it would be easy to just)\b/i,
		"arguing with no one or strawman",
	],
	[
		/\b(that is the real win|that distinction matters|read that again|let that sink in|this shows the importance of|the message was clear)\b/i,
		"standalone cliché closer",
	],
	[/^(Overall|Ultimately),\s/, "restatement closer"],
	[
		/\b(the real question is|at its core|what really matters|the deeper issue|the heart of the matter|becomes a trap|the language of|the currency of|the architecture of)\b/i,
		"aphorism or deep saying",
	],
	// Rhythm, qualifiers, inflation, stock words
	[/\bearns? (its|their) (keep|place)\b/i, "mannered phrase"],
	[/\b(quietly|silently)\b/i, "personification, check it describes the code"],
	[/\bhonest(ly)?\b/i, "self-description"],
	[/\bcrucial(ly)?\b/i, "emphasis word"],
	[/\b(could potentially|might arguably|to be fair|it'?s also possible|in some cases it may)\b/i, "stacked qualifier"],
	[/\b(seamless|blazing|powerful|robust|next-generation|cutting-edge|game.?chang\w*)\b/i, "promotional adjective"],
	[
		/\b(delve|tapestry|landscape|testament|realm|pivotal|meticulous(ly)?|intricate|intricacies|interplay|underscores|underscored|underscoring|showcases|showcased|showcasing|vibrant|bolstered|garner(s|ed|ing)?|deep dive|enduring|aligns? with|additionally)\b/i,
		"stock AI word",
	],
	[
		/\b(stands as a testament|pivotal moment|plays a key role|setting the stage for|evolving landscape|continues to thrive|the future looks bright|exciting times ahead|step in the right direction)\b/i,
		"inflated significance",
	],
	[/,\s+(highlighting|underscoring|emphasizing|reflecting|symbolizing|cultivating|fostering|encompassing|showcasing)\b/i, "shallow trailing -ing clause"],
	[/\b(serves as|stands as|functions as|operates as|boasts)\b/i, "inflated substitute for is/are/has"],
	// Chronology, feelings, meta-document residue
	[/\b(coding agents?|colleagues?) (wrote|implemented|built)\b|\bco-?author/i, "credit or chronology"],
	[/\b(earlier|original|previous) version\b|\boriginally\b/i, "project history"],
	[/\byou (feel|will feel|might feel)\b|\bI (felt|was (surprised|relieved|frustrated))\b/i, "invented feeling"],
	[/\b(based on available information|in the provided sources|not widely documented|it is believed that)\b/i, "knowledge-limit disclaimer"],
	[/\b(the table below|this section (covers|explains|is organized)|was added to replace)\b/i, "writing about the document instead of its subject"],
];

const STOP = new Set(
	"a an the and or but in on of to for with by from at as is are was were be been being that this these those it its they them their we our you your not no into over under without when where why how what which who whose do does did can could will would should may might".split(
		" ",
	),
);
const contentWords = (s) => new Set((s.toLowerCase().match(/[a-z]{3,}/g) || []).filter((w) => !STOP.has(w)));
const stripCodeAndUrls = (s) => s.replace(/`[^`\n]+`/g, "CODE").replace(/\]\([^)\n]+\)/g, "](URL)");
const stripQuotes = (s) => s.replace(/"[^"\n]{2,}"/g, '""');

let errors = 0;
for (const f of files) {
	const text = fs.readFileSync(f, "utf8").replace(/\r/g, "");
	const rawLines = text.split("\n");
	let startIdx = 0;
	if (rawLines[0] && rawLines[0].trim() === "---") {
		for (let i = 1; i < rawLines.length; i++) {
			if (rawLines[i].trim() === "---") {
				startIdx = i + 1;
				break;
			}
		}
	}
	const proseLines = [];
	let inFence = false;
	let fenceChar = "";
	for (let i = startIdx; i < rawLines.length; i++) {
		const raw = rawLines[i];
		const fm = raw.match(/^\s*(`{3,}|~{3,})/);
		if (fm) {
			if (!inFence) {
				inFence = true;
				fenceChar = fm[1][0];
			} else if (fm[1][0] === fenceChar) {
				inFence = false;
				fenceChar = "";
			}
			continue;
		}
		if (inFence) continue;
		proseLines.push({ lineNum: i + 1, raw });
	}

	const h1 = proseLines.filter((l) => /^# .+$/.test(l.raw));
	const title = h1[0] ? h1[0].raw.slice(2).trim() : "";
	const titleLineNum = h1[0] ? h1[0].lineNum : -1;
	const bodyLines = proseLines.filter((l) => l.lineNum !== titleLineNum);
	const words = bodyLines
		.map((l) => l.raw)
		.join("\n")
		.split(/\s+/)
		.filter(Boolean).length;

	const out = [];
	const err = (m) => {
		out.push(`ERROR ${m}`);
		errors++;
	};
	if (h1.length !== 1 && !chapter) err(`expected exactly one "# Title" line, found ${h1.length}`);
	if (title.length > maxTitle) err(`title is ${title.length} characters`);

	let prevHeading = null;
	let ratherCount = 0;
	for (const { lineNum, raw } of bodyLines) {
		const at = `line ${lineNum}`;
		const trimmed = raw.trim();
		if (/^([-*_])\1{2,}$/.test(trimmed)) {
			out.push(`WARN  ${at}: decorative horizontal rule`);
			prevHeading = null;
			continue;
		}
		const stripped = stripCodeAndUrls(raw);
		if (book && /^\s*>/.test(raw)) continue;
		const clean = book ? stripQuotes(stripped) : stripped;
		const dMatch = clean.match(dashRe);
		if (dMatch) err(`${at}: dash "${dMatch[0].trim()}"`);
		const dateMatch = clean.match(dateRe);
		if (dateMatch && !book) err(`${at}: date or chronology "${dateMatch[0]}"`);
		const relMatch = book && clean.match(relDateRe);
		if (relMatch) err(`${at}: writer's chronology "${relMatch[0]}"`);
		const chatMatch = clean.match(chatbotRe);
		if (chatMatch) err(`${at}: chatbot residue "${chatMatch[0]}"`);

		const hm = raw.match(/^(#{2,3})\s+(.+)$/);
		if (hm) {
			const htxt = hm[2].trim();
			prevHeading = htxt;
			if (/→|[\u{1F300}-\u{1FAFF}]/u.test(htxt)) out.push(`WARN  ${at}: decorative emoji or arrow in heading`);
			continue;
		}

		if (trimmed && prevHeading) {
			const firstSent = clean.trim().split(/(?<=[.!?])\s+/)[0] || "";
			const sentWords = firstSent.split(/\s+/).filter(Boolean);
			const isShortStandalone = clean.trim() === firstSent && sentWords.length <= 10;
			if (sentWords.length <= 7 || isShortStandalone) {
				const hw = contentWords(prevHeading);
				const sw = contentWords(firstSent);
				let shared = 0;
				for (const w of sw) if (hw.has(w)) shared++;
				const denom = Math.min(hw.size, Math.max(1, sw.size));
				if (hw.size > 0 && shared >= 2 && shared / denom >= 0.5) {
					out.push(`WARN  ${at}: first sentence echoes heading "${prevHeading}"`);
				}
			}
			prevHeading = null;
		}

		if (/^\s*(?:[-*]|\d+\.)\s+\*\*[^*\n]{2,50}\*\*/.test(raw)) {
			out.push(`WARN  ${at}: bold-labeled list item`);
		}

		// Leave quoted passages and blockquotes out of style WARNs.
		if (/^\s*>/.test(raw)) continue;
		const unquoted = stripQuotes(clean);
		const rt = unquoted.match(/\brather than\b/gi);
		if (rt) ratherCount += rt.length;
		for (const [re, why] of tells) {
			if (book && why === "project history") continue;
			const m = unquoted.match(re);
			if (m) out.push(`WARN  ${at}: ${why}: "${m[0]}"`);
		}
	}
	if (ratherCount >= 4) out.push(`WARN  document: dense "rather than" usage (${ratherCount}x); check whether each contrast adds information`);

	console.log(`${f}: ${words} words, title "${title}"`);
	for (const l of out) console.log(`  ${l}`);
}
process.exit(errors ? 1 : 0);
