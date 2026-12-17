"""The tools that add to the library: capture a source, file a fact, a book or a note."""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
import urllib.request
import urllib.robotparser
from pathlib import Path
from urllib.parse import urlsplit

from trial_store import (BOOK_KINDS, CORRECTION_TITLE, EVIDENCE, IMAGE_TYPES, LABELS, READ_VIA, Library,
                         fail, next_id, today)
from trial_text import EMBED, FOOTNOTE, html_to_text, injected, normalize_text, normalize_url, split_chapters


def cmd_capture(lib: Library, args: argparse.Namespace) -> None:
    sources = lib.load("sources")
    norm = normalize_url(args.url)
    for source in sources:
        if source["norm"] == norm and not args.again:
            print(f"{source['id']} duplicate (already held; pass --again for a new dated copy)")
            return
    if args.read_via not in READ_VIA:
        fail(f"--read-via must be one of {sorted(READ_VIA)}")
    image = None
    if args.file:
        if args.read_via in ("summary_tool", "snippet"):
            fail("what a summarising tool or a snippet gave you is reading notes for your report, not a source")
        if Path(args.file).suffix.lower() in IMAGE_TYPES:
            image = (Path(args.file).read_bytes(), Path(args.file).suffix.lower())
            raw = ""
        else:
            raw = Path(args.file).read_text(encoding="utf-8", errors="replace")
        witness = "one researcher"
    else:
        parts = urlsplit(args.url)
        agent = "hartlib/0.1 (personal research library)"
        allowed, notice = True, None
        try:  # fetch robots.txt with our own agent string; the parser's default fetch is often refused
            probe = urllib.request.Request(f"{parts.scheme}://{parts.netloc}/robots.txt", headers={"User-Agent": agent})
            with urllib.request.urlopen(probe, timeout=15) as response:
                rules = response.read().decode("utf-8", errors="replace")
            robots = urllib.robotparser.RobotFileParser()
            robots.parse(rules.splitlines())
            allowed = robots.can_fetch("hartlib", args.url)
            notice = re.search(r"automated[^\n]{0,120}\n?[^\n]{0,40}prohibited|prohibited[^\n]{0,160}automated", rules, re.I)
        except Exception:  # no readable robots.txt is not a refusal
            pass
        if notice:
            allowed = False
        if not allowed:
            fail(f"{parts.netloc} closes this page to automated readers in its robots.txt, so the library will not copy it. "
                 "Read it yourself in a browser and upload what you saw with --file --read-via own_browser")
        try:
            request = urllib.request.Request(args.url, headers={"User-Agent": agent})
            with urllib.request.urlopen(request, timeout=30) as response:
                body = response.read()
                kind = response.headers.get_content_type()
            if kind.startswith("image/"):
                image = (body, "." + kind.split("/")[1].replace("jpeg", "jpg").split("+")[0])
                raw = ""
            else:
                raw = body.decode("utf-8", errors="replace")
        except Exception as exc:  # the caller needs the reason, whatever it is
            fail(f"the library could not copy {args.url} ({exc}). Save the page from your own browser and pass --file")
        witness = "library"
    if image:
        if args.describe_file:
            args.describe = Path(args.describe_file).read_text(encoding="utf-8").strip()
        if not args.describe or len(args.describe) < 60:
            fail("an image needs --describe: what is visibly in it, with any text on screen transcribed exactly. "
                 "Save it, look at it, then capture it with the description")
        text = "[Description of an image, written by lane " + lib.lane + "; not yet reviewed against the image]\n\n" + args.describe
    else:
        text = html_to_text(raw) if "<" in raw[:2000] and "</" in raw else raw
    blocked = None if image else re.search(r"access denied|403 forbidden|enable javascript|verify you are (a )?human|are you a robot|"
                        r"before you continue|consent to|sign in to continue|log in to continue", text[:3000], re.I)
    if not image and len(text.strip()) < 200 and not args.thin:
        fail(f"the copy of {args.url} holds {len(text.strip())} characters, so the page was probably blocked or needs "
             "a browser. Save it from your own browser and pass --file, or pass --thin if the page really is this short")
    sid = next_id(sources, "S")
    (lib.dir / "sources" / f"{sid}.txt").write_text(text, encoding="utf-8")
    if image:
        (lib.dir / "sources" / f"{sid}{image[1]}").write_bytes(image[0])
    sources.append({"id": sid, "url": args.url, "norm": norm, "title": args.title, "why": args.why,
                    "rating": args.rating, "read_via": args.read_via, "witness": witness,
                    "specimen": bool(args.specimen), "media": "image" if image else "text", "status": "read", "captured": today(), "lane": lib.lane,
                    "sha256": hashlib.sha256(text.encode()).hexdigest()})
    lib.save("sources", sources)
    lib.log("capture", sid)
    print(f"{sid} stored ({len(text)} characters, witness: {witness}). Read it with `read {sid}` and quote from that copy.")
    if blocked:
        print(f"  warning: the copy contains {blocked.group(0)!r}; it may be a consent wall or a refusal, not the page. Read it before relying on it")


def nearest(facts: list[dict], text: str) -> list[dict]:
    words = set(re.findall(r"[a-z]{4,}", text.lower()))
    scored = []
    for fact in facts:
        other = set(re.findall(r"[a-z]{4,}", fact["text"].lower()))
        if words and other and len(words & other) / len(words | other) >= 0.35:
            scored.append(fact)
    return scored[:3]


def cmd_file(lib: Library, args: argparse.Namespace) -> None:
    if args.what == "fact":
        file_fact(lib, args)
    elif args.what == "book":
        file_book(lib, args)
    else:
        notes = lib.load("notes")
        note = {"id": next_id(notes, "N"), "text": args.text, "lane": lib.lane, "date": today(), "on": args.on}
        if injected(args.text or ""):
            fail("a note may not contain text that reads like an instruction to an agent")
        notes.append(note)
        lib.save("notes", notes)
        print(note["id"])


def file_fact(lib: Library, args: argparse.Namespace) -> None:
    try:
        fact = json.loads(args.json)
    except json.JSONDecodeError as exc:
        fail(f"--json is not valid JSON ({exc.msg})")
    facts, sources = lib.load("facts"), {s["id"]: s for s in lib.load("sources")}
    for field in ("text", "label", "attribution", "evidence"):
        if not fact.get(field):
            fail(f"a fact needs {field!r}")
    if fact["label"] not in LABELS:
        fail(f"label must be one of {sorted(LABELS)}")
    bad = injected(fact["text"])
    if bad:
        fail(f"the statement contains {bad!r}, which reads like an instruction. Describe in your own words")
    evidence = fact["evidence"]
    kind = evidence.get("kind")
    if kind not in EVIDENCE:
        fail(f"evidence.kind must be one of {sorted(EVIDENCE)}")
    if fact["label"] == "hypothesis" and kind != "derivation":
        fail("a hypothesis is reasoned from facts (evidence.kind 'derivation'); a source's own conjecture is a source_claim")
    if kind == "quotation":
        source = sources.get(evidence.get("source", ""))
        if not source:
            fail("a quotation needs evidence.source, the id of a stored source")
        if source["read_via"] not in ("library_copy", "own_browser", "repository"):
            fail(f"{source['id']} was read through a {source['read_via']}; it cannot support a fact")
        quote = normalize_text(evidence.get("quote", ""))
        if len(quote) < 3:
            fail("a quotation needs evidence.quote, the exact passage, of at least three characters")
        if quote not in normalize_text(lib.source_text(source["id"])):
            fail(f"the passage is not in the stored copy of {source['id']}. Read the copy and quote from it exactly")
        if not evidence.get("origin"):
            fail("a quotation needs evidence.origin: where the content first came from")
        for extra in evidence.get("more", []):  # a fact resting on two sources carries a quotation from each
            other = sources.get(extra.get("source", ""))
            if not other or normalize_text(extra.get("quote", "")) not in normalize_text(lib.source_text(other["id"])):
                fail(f"an additional quotation is not in the stored copy of {extra.get('source')}")
        if source.get("media") == "image":
            reviewed = (source.get("description_review") or {}).get("verdict") == "supported"
            fact["rests_on"] = ("an image description, reviewed against the image by an independent reviewer" if reviewed
                                else "an image description that has not yet been reviewed")
    elif kind == "derivation":
        known = {f["id"] for f in facts}
        missing = [i for i in evidence.get("facts", []) if i not in known]
        if not evidence.get("facts") or missing:
            fail(f"a derivation needs evidence.facts, existing fact ids (missing: {missing})")
        if fact["label"] == "hypothesis":
            if not (fact.get("would_change") or "").strip():
                fail("a hypothesis names in would_change the observation or experiment that would settle it")
        elif fact["label"] != "inference" or not fact.get("likelihood"):
            fail("a derivation is labelled inference and carries a likelihood word, or is a hypothesis with would_change")
    elif kind == "observation":
        if evidence.get("source") not in sources or not evidence.get("method") or not evidence.get("date"):
            fail("an observation needs evidence.source (a stored source), evidence.method (how you counted or read it) and evidence.date")
    else:
        if not evidence.get("searched") or not evidence.get("date"):
            fail("an absence needs evidence.searched (where and how you looked) and evidence.date")
    fact.update({"id": next_id(facts, "F"), "status": "proposed", "lane": lib.lane, "family": lib.family,
                 "date": today(), "verdicts": [], "challenge": "not challenged"})
    similar = [f for f in nearest(facts, fact["text"])
               if not (fact.get("key") and f.get("key") and (f.get("key"), f.get("subject")) != (fact.get("key"), fact.get("subject")))]
    facts.append(fact)
    lib.save("facts", facts)
    lib.log("fact", fact["id"])
    print(f"{fact['id']} filed as proposed")
    if len(fact["text"].split()) > 45 or fact["text"].count(";") >= 2:
        print("  note: this reads as more than one statement. Everything in a fact must be in the source it cites; "
              "consider splitting it")
    for other in similar:
        print(f"  nearest held fact: {other['id']} [{other['status']}] {other['text'][:100]}")
    if similar:
        print("  if one of these says the same thing, attach your evidence to it instead of keeping a duplicate")


def file_book(lib: Library, args: argparse.Namespace) -> None:
    books = lib.load("books")
    known = {f["id"] for f in lib.load("facts")}
    text = Path(args.file).read_text(encoding="utf-8")
    missing = sorted(set(FOOTNOTE.findall(text)) - known)
    if missing:
        fail(f"footnotes cite facts that do not exist: {' '.join(missing)}")
    absent = sorted(set(EMBED.findall(text)) - {m["id"] for m in lib.load("media")})
    if absent:
        fail(f"the text places media that does not exist: {' '.join(absent)}. Add the file first with media --file")
    if args.id is None:
        if args.kind == "report":
            fail("there are no new reports. Put what you learned into the book on the topic, chapter by chapter, and the account of the sitting in a note on the inquiry")
        if args.title and CORRECTION_TITLE.search(args.title):
            fail("this title announces a correction. A correction is not a new book: revise the book it corrects, chapter by chapter")
        if args.kind not in BOOK_KINDS or not args.title:
            fail(f"a new book needs --kind (one of {sorted(BOOK_KINDS)}) and --title")
        if "## Abstract" not in text:
            fail("a book needs an abstract: a chapter headed '## Abstract'")
        statements = [l for l in split_chapters(text).get("Abstract", "").splitlines() if l.strip()]
        if len(statements) > 12:
            fail(f"the abstract has {len(statements)} lines; the limit is twelve statements")
        bid = next_id(books, "B")
        name = f"{bid}-{re.sub(r'[^a-z0-9]+', '-', args.title.lower()).strip('-')[:50]}.md"
        (lib.dir / "books" / name).write_text(text, encoding="utf-8")
        books.append({"id": bid, "kind": args.kind, "title": args.title, "file": name, "edition": 1,
                      "lane": lib.lane, "family": lib.family, "date": today()})
        lib.save("books", books)
        lib.log("book", bid)
        print(f"{bid} filed ({args.kind}, edition 1)")
        return
    book = next((b for b in books if b["id"] == args.id), None)
    if not book:
        fail(f"no book {args.id}")
    if not args.chapter or args.base_edition is None:
        fail("a revision names one --chapter and the --base-edition it was written against")
    if args.base_edition != book["edition"]:
        fail(f"{book['id']} is at edition {book['edition']}, not {args.base_edition}. Read the current edition and start again")
    path = lib.dir / "books" / book["file"]
    current = path.read_text(encoding="utf-8")
    chapters = split_chapters(current)
    lines = text.strip().splitlines()
    if lines and lines[0].startswith("## "):
        lines = lines[1:]  # the chapter file may repeat its own heading; the library keeps one
    text = "\n".join(lines).strip()
    if re.search(r"^## ", text, re.M):
        fail("a revision is one chapter; this file contains other '## ' headings")
    if args.chapter not in chapters:
        if not args.new_chapter:
            fail(f"{book['id']} has no chapter {args.chapter!r}. Its chapters are: {', '.join(chapters)}. "
                 "If the book's form lists this chapter, add it with --new-chapter")
        current = path.read_text(encoding="utf-8").rstrip() + f"\n\n## {args.chapter}\n\n"
        path.write_text(current, encoding="utf-8")
        chapters = split_chapters(current)
    dropped = sorted(set(FOOTNOTE.findall(chapters[args.chapter])) - set(FOOTNOTE.findall(text)))
    if dropped and not args.dropped_reason:
        fail(f"this revision drops footnotes {' '.join(dropped)}. Give --dropped-reason, or keep them")
    lost = sorted(set(EMBED.findall(chapters[args.chapter])) - set(EMBED.findall(text)))
    if lost and not args.dropped_reason:
        fail(f"this revision drops the media {' '.join(lost)}. Give --dropped-reason, or keep them")
    dropped += lost
    current = path.read_text(encoding="utf-8")
    editions = lib.dir / "books" / ".editions"
    editions.mkdir(exist_ok=True)
    shutil.copy(path, editions / f"{book['id']}-edition-{book['edition']}.md")
    head, _, rest = current.partition(f"## {args.chapter}\n")
    tail = rest[len(chapters[args.chapter]):] if rest.startswith(chapters[args.chapter]) else ""
    path.write_text(head + f"## {args.chapter}\n\n" + text.strip() + "\n\n" + tail.lstrip("\n"), encoding="utf-8")
    book["edition"] += 1
    book.setdefault("revisions", []).append({"edition": book["edition"], "chapter": args.chapter, "lane": lib.lane,
                                             "date": today(), "dropped": dropped, "reason": args.dropped_reason})
    book.pop("needs_revision", None)
    lib.save("books", books)
    lib.log("revise", book["id"])
    print(f"{book['id']} is now at edition {book['edition']}; chapter {args.chapter!r} revised")
