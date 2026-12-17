"""The media tool: the owner's own pictures and files, and the chapters they are attached to."""

from __future__ import annotations

import argparse
import hashlib
import shutil
from pathlib import Path

from trial_store import IMAGE_TYPES, Library, fail, next_id, today
from trial_text import injected, split_chapters


def cmd_media(lib: Library, args: argparse.Namespace) -> None:
    items = lib.load("media")
    bad = injected(" ".join(filter(None, (args.title, args.describe, args.collection, args.tags))))
    if bad:
        fail(f"the description contains {bad!r}, which reads like an instruction. Say what the file shows, in your own words")
    if args.file:
        source = Path(args.file)
        digest = hashlib.sha256(source.read_bytes()).hexdigest()
        item = next((m for m in items if m["sha256"] == digest), None)
        if item:
            print(f"{item['id']} is this same file, already held as {item['title']!r}")
        else:
            mid = next_id(items, "M")
            item = {"id": mid, "name": source.name, "file": f"{mid}{source.suffix.lower()}", "title": source.stem.replace("_", " ").replace("-", " "),
                    "kind": "image" if source.suffix.lower() in IMAGE_TYPES else "document", "description": "", "collection": "", "tags": [],
                    "sha256": digest, "added": today(), "lane": lib.lane, "attached": []}
            items.append(item)
            print(f"{mid} kept: {item['title']!r} ({item['kind']})")
    else:
        item = next((m for m in items if m["id"] == args.id), None)
        if not item:
            fail("media needs --file, a file to add, or --id, an item the library holds")
    if args.book:
        place(lib, args, item)
    elif args.detach:
        fail("--detach needs --book and --chapter: the page to take it off")
    for field, value in (("title", args.title), ("description", args.describe), ("collection", args.collection)):
        if value is not None:
            item[field] = value
    if args.tags is not None:
        item["tags"] = sorted({t.strip().lower() for t in args.tags.split(",") if t.strip()})
    if args.file:
        (lib.dir / "media").mkdir(exist_ok=True)
        if not (lib.dir / "media" / item["file"]).exists():
            shutil.copy(args.file, lib.dir / "media" / item["file"])
    lib.save("media", items)
    lib.log("media", item["id"])
    if item["kind"] == "image" and not item["description"]:
        print("  it has no description, so search finds it only by its title. Look at it, then describe it with --describe")


def place(lib: Library, args: argparse.Namespace, item: dict) -> None:
    book = next((b for b in lib.load("books") if b["id"] == args.book), None)
    if not book:
        fail(f"no book {args.book}")
    chapters = split_chapters((lib.dir / "books" / book["file"]).read_text(encoding="utf-8"))
    if args.chapter not in chapters:
        fail(f"{args.book} has no chapter {args.chapter!r}. Its chapters are: {', '.join(chapters)}")
    page = {"book": args.book, "chapter": args.chapter}
    if args.detach:
        if page not in item["attached"]:
            fail(f"{item['id']} is not attached to {args.book}, chapter {args.chapter!r}")
        item["attached"].remove(page)
    elif page not in item["attached"]:
        item["attached"].append(page)
    print(f"{item['id']} {'taken off' if args.detach else 'attached to'} {args.book}, chapter {args.chapter!r}")
