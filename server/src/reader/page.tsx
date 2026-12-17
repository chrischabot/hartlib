// The HTML documents the reading room sends: the app itself, rendered on the server so the first paint is
// complete, and small plain pages for signing in, consent and errors. The stylesheet is inlined, so the
// only requests on the way to first paint are the document and the font.
import { renderToString } from "react-dom/server";
import { App } from "../../web/app";
import { Mark } from "../../web/icons";
import type { Boot } from "../../web/types";
import { escapeHtml as esc } from "../text";
import { CSS, FONT, ICON, SCRIPT } from "./assets.gen";

const HEADERS = {
	"Content-Type": "text/html; charset=utf-8",
	"Cache-Control": "private, no-store",
	"X-Frame-Options": "DENY",
	"X-Content-Type-Options": "nosniff",
	"Referrer-Policy": "same-origin",
	"Content-Security-Policy":
		"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none';",
};

function head(title: string, description: string): string {
	return [
		'<!doctype html><html lang="en"><head><meta charset="utf-8">',
		'<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">',
		`<title>${esc(title)}</title>`,
		`<meta name="description" content="${esc(description)}">`,
		'<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">',
		'<meta name="theme-color" content="#111111" media="(prefers-color-scheme: dark)">',
		'<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes">',
		'<meta name="apple-mobile-web-app-status-bar-style" content="default"><meta name="apple-mobile-web-app-title" content="Hartlib">',
		`<link rel="icon" href="${ICON}" type="image/svg+xml"><link rel="apple-touch-icon" href="/icons/touch-icon.png"><link rel="manifest" href="/manifest.webmanifest">`,
		`<link rel="preload" href="${FONT}" as="font" type="font/woff2" crossorigin>`,
		`<style>${CSS}</style></head>`,
	].join("");
}

/** JSON inside a script element: nothing in it may close the element or start a comment. */
const scriptJson = (value: unknown): string => JSON.stringify(value).replace(/[<\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);

export function appPage(boot: Boot, title: string): Response {
	const html = renderToString(<App boot={boot} />);
	return new Response(
		`${head(title, "Hartlib, a research library: studies and reports whose every statement traces to a stored source.")}<body class="room"><div id="root">${html}</div><script id="boot" type="application/json">${scriptJson(boot)}</script><script type="module" src="${SCRIPT}"></script></body></html>`,
		{ headers: { ...HEADERS, Link: `<${SCRIPT}>; rel=modulepreload` } },
	);
}

/** A plain page around a little HTML that the caller has already escaped. */
export function plainPage(title: string, body: string, opts: { status?: number; wide?: boolean } = {}): Response {
	const mark = renderToString(<Mark size={40} />);
	return new Response(
		`${head(`${title} · Hartlib`, "Hartlib, a private research library.")}<body class="plain"><main class="plain-card${opts.wide ? " wide" : ""}">${mark}${body}</main></body></html>`,
		{
			status: opts.status ?? 200,
			headers: HEADERS,
		},
	);
}

const GOOGLE =
	'<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z"/><path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z"/><path fill="#FBBC05" d="M3.97 10.72A5.4 5.4 0 0 1 3.68 9c0-.6.1-1.18.29-1.72V4.95H.96A9 9 0 0 0 0 9c0 1.45.35 2.83.96 4.05l3.01-2.33z"/><path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 9 0 9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z"/></svg>';

export function signInPage(opts: { next: string; google: boolean; problem?: string; status?: number }): Response {
	const problem = opts.problem ? `<p class="problem" role="alert">${esc(opts.problem)}</p>` : "";
	const action = opts.google
		? `<form method="get" action="/auth/google"><input type="hidden" name="next" value="${esc(opts.next)}"><button class="button" type="submit">${GOOGLE}Continue with Google</button></form>`
		: `<form method="post" action="/signin"><input type="hidden" name="next" value="${esc(opts.next)}"><label class="sr" for="key" hidden>Lane key</label><input class="field" id="key" type="password" name="key" placeholder="Lane key" autocomplete="current-password" aria-label="Lane key" required><button class="button" type="submit">Sign in</button></form>`;
	return plainPage("Sign in", `<h1>Hartlib</h1>${problem}${action}`, { status: opts.status });
}
