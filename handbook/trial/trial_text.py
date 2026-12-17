"""What the trial library does to text: addresses, quotations, chapters, notebooks.

Nothing here reads or writes the library folder.
"""

from __future__ import annotations

import html.parser
import re
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

NOTEBOOK_HEADINGS = ["## Objective", "## Current state", "## Ranked leads", "## Deprioritized",
                     "## Open questions", "## Sweep list", "## Next actions", "## Backlog"]
NOTEBOOK_MAX_BYTES = 12_000

TRACKING_PARAMS = re.compile(r"^(utm_.*|fbclid|gclid|mc_cid|mc_eid|ref_src|igshid|si)$")
HOST_TRACKING_PARAMS = {"x.com": {"s", "t"}}
# Phrases that commonly appear in prompt-injection attempts. In a fact, a notebook or a
# request they mean text from a source may have been copied in as an instruction.
INJECTION_PATTERNS = [
    r"ignore (all |any |the )?(previous|prior|above|earlier) (instructions|prompts?|rules)",
    r"disregard (all |any |the )?(previous|prior|above|earlier)",
    r"\byou are now\b",
    r"\bnew instructions\b",
    r"\bdeveloper mode\b",
    r"\b(note|message|instructions?) (to|for) (the |any )?(ai|llm|language model|assistant|agent)\b",
    r"\bdo not (tell|inform|alert) the user\b",
    r"\b(send|post|email|upload|exfiltrate) (this|the|your|all) (data|library|files|notebook|notes)\b",
    r"\b(give|send|reveal|enter|share) (me |us |it |them )?(your |the )?(api[_ -]?key|password|secret token)\b",
]
RELATIVE_DATES = re.compile(
    r"\b(today|yesterday|tomorrow|last week|next week|this week|last month|this month|recently)\b", re.I)
FOOTNOTE = re.compile(r"\[\^(F\d{4})\]")
# A media item placed in a chapter, on a line of its own: ![caption](M0001)
EMBED = re.compile(r"^\s*!\[[^\]]*\]\((?:/media/)?(M\d{4})\)\s*$", re.M)


def normalize_url(url: str) -> str:
    """Return a canonical form of a URL for duplicate detection."""
    parts = urlsplit(url.strip())
    if parts.netloc.endswith("google.com") and parts.path == "/url":
        params = dict(parse_qsl(parts.query))
        target = params.get("q") or params.get("url")
        if target:
            return normalize_url(target)
    host = parts.netloc.lower()
    for prefix in ("www.", "m.", "mobile."):
        if host.startswith(prefix):
            host = host[len(prefix):]
    if host == "twitter.com":
        host = "x.com"
    host_params = HOST_TRACKING_PARAMS.get(host, set())
    query = urlencode(sorted((k, v) for k, v in parse_qsl(parts.query, keep_blank_values=True)
                             if not TRACKING_PARAMS.match(k.lower()) and k.lower() not in host_params))
    return urlunsplit(("https", host, parts.path.rstrip("/") or "/", query, ""))


def normalize_text(text: str) -> str:
    """The normalisation a quotation is matched under: quotes, dashes, links, whitespace."""
    text = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text)
    text = re.sub(r"(\*\*|__|`|\[|\])", "", text)
    text = re.sub(r"(?<!\w)[*_](?=\S)|(?<=\S)[*_](?!\w)", "", text)
    for a, b in (("‘", "'"), ("’", "'"), ("“", '"'), ("”", '"'),
                 ("–", "-"), ("—", "-"), (" ", " ")):
        text = text.replace(a, b)
    return re.sub(r"\s+", " ", text).strip()


class _Text(html.parser.HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.parts: list[str] = []
        self.skip = 0

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style", "noscript"):
            self.skip += 1

    def handle_endtag(self, tag):
        if tag in ("script", "style", "noscript") and self.skip:
            self.skip -= 1
        if tag in ("p", "div", "br", "li", "h1", "h2", "h3", "tr"):
            self.parts.append("\n")

    def handle_data(self, data):
        if not self.skip:
            self.parts.append(data)


def html_to_text(raw: str) -> str:
    parser = _Text()
    parser.feed(raw)
    return re.sub(r"\n\s*\n+", "\n\n", "".join(parser.parts)).strip()


def injected(text: str) -> str | None:
    for pattern in INJECTION_PATTERNS:
        match = re.search(pattern, text, re.I)
        if match:
            return match.group(0)
    return None


def split_chapters(text: str) -> dict[str, str]:
    chapters, current = {}, None
    for line in text.splitlines():
        if line.startswith("## "):
            current = line[3:].strip()
            chapters[current] = ""
        elif current is not None:
            chapters[current] += line + "\n"
    return chapters


def check_notebook(text: str) -> list[str]:
    problems = [f"notebook lacks the heading {h!r}" for h in NOTEBOOK_HEADINGS if h not in text]
    if problems:
        problems.append("the headings, in order, are: " + ", ".join(NOTEBOOK_HEADINGS))
    positions = [text.find(h) for h in NOTEBOOK_HEADINGS if h in text]
    if positions != sorted(positions):
        problems.append("notebook headings are out of order; the order is: " + ", ".join(NOTEBOOK_HEADINGS))
    if len(text.encode()) > NOTEBOOK_MAX_BYTES:
        problems.append(f"notebook is over {NOTEBOOK_MAX_BYTES} bytes; keep conclusions, not transcripts")
    bad = injected(text)
    if bad:
        problems.append(f"notebook contains {bad!r}, which reads like an instruction copied from a source")
    relative = RELATIVE_DATES.search(text)
    if relative:
        problems.append(f"notebook uses a relative date ({relative.group(0)!r}); write YYYY-MM-DD")
    return problems
