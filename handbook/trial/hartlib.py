#!/usr/bin/env python3
"""A folder that stands in for the Hartlib library, for trying the handbook.

Each subcommand is one of the tools the handbook names. The script enforces the
rules the server will enforce: a quotation must be in the stored copy, a review
comes from a fresh agent that did not write the work, a book is one volume on its topic (no
reports, no correction books), and a chapter is revised against the edition it
was based on. It is adapted from the
research-loop skill's dataroom.py and uses only the Python standard library.

  hartlib.py init PATH [--seed]              create a library folder
  hartlib.py -L PATH -l LANE brief           status, notices, what needs doing
  hartlib.py -L PATH -l LANE guide NAME      a skill or reference from the handbook
  hartlib.py -L PATH -l LANE search WORDS    books by title and heading first, then facts, sources and media
  hartlib.py -L PATH -l LANE read ID         any record (S, F, B, I, R ids)
  hartlib.py -L PATH -l LANE capture ...     hand over a source
  hartlib.py -L PATH -l LANE file fact|book|note ...
  hartlib.py -L PATH -l LANE media ...       add or describe the owner's own files, and attach them to chapters
  hartlib.py -L PATH -l LANE review ...      a verdict on a fact, or a suspicious source
  hartlib.py -L PATH -l LANE inquire ...     open an inquiry or rewrite its notebook
  hartlib.py -L PATH -l LANE request ...     leave, list, accept or complete a request
  hartlib.py -L PATH check                   validate the folder
"""

from __future__ import annotations

import argparse
import fcntl
import json
import shutil
import sys
from pathlib import Path

sys.dont_write_bytecode = True  # agents run this from the repository; leave no __pycache__ beside it

from trial_exchange import cmd_inquire, cmd_request, cmd_review
from trial_filing import cmd_capture, cmd_file
from trial_media import cmd_media
from trial_reading import cmd_brief, cmd_compare, cmd_guide, cmd_list, cmd_read, cmd_search
from trial_store import DEFAULT_LANES, Library, fail, today
from trial_text import EMBED, FOOTNOTE, check_notebook, normalize_text


def cmd_init(args: argparse.Namespace) -> None:
    directory = Path(args.path).expanduser().resolve()
    if (directory / "library.json").exists():
        fail(f"{directory} already holds a library")
    for sub in ("sources", "books", "inquiries"):
        (directory / sub).mkdir(parents=True, exist_ok=True)
    (directory / "library.json").write_text(json.dumps({"created": today(), "lanes": DEFAULT_LANES}, indent=2) + "\n")
    if args.seed:
        shutil.copytree(Path(__file__).resolve().parent / "seed", directory, dirs_exist_ok=True)
    print(f"library created at {directory}" + (" with the seed fixture" if args.seed else ""))
    print("lanes: " + ", ".join(f"{n} ({f})" for n, f in DEFAULT_LANES.items()))


def cmd_check(lib: Library, args: argparse.Namespace) -> None:
    problems = []
    facts, sources = lib.load("facts"), {s["id"]: s for s in lib.load("sources")}
    for fact in facts:
        evidence = fact["evidence"]
        if evidence["kind"] == "quotation":
            if evidence["source"] not in sources:
                problems.append(f"{fact['id']} cites a source that does not exist")
            elif normalize_text(evidence["quote"]) not in normalize_text(lib.source_text(evidence["source"])):
                problems.append(f"{fact['id']}: its passage is not in {evidence['source']}")
        if fact["status"] == "checked" and not any(v.get("verdict") == "supported" for v in fact["verdicts"]):
            problems.append(f"{fact['id']} is checked without a supporting verdict")
    known = {f["id"] for f in facts}
    for book in lib.load("books"):
        text = (lib.dir / "books" / book["file"]).read_text(encoding="utf-8")
        for cited in sorted(set(FOOTNOTE.findall(text)) - known):
            problems.append(f"{book['id']} cites {cited}, which does not exist")
        for placed in sorted(set(EMBED.findall(text)) - {m["id"] for m in lib.load("media")}):
            problems.append(f"{book['id']} shows {placed}, which does not exist")
    for path in (lib.dir / "inquiries").glob("I*.json"):
        problems += [f"{path.stem}: {p}" for p in check_notebook(json.loads(path.read_text()).get("notebook", ""))]
    for problem in problems:
        print("problem: " + problem)
    print(f"{len(problems)} problems")
    sys.exit(1 if problems else 0)


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("-L", "--lib", help="the library folder")
    parser.add_argument("-l", "--lane", help="your lane, such as claude, codex or gemini")
    sub = parser.add_subparsers(dest="command", required=True)
    p = sub.add_parser("init"); p.add_argument("path"); p.add_argument("--seed", action="store_true")
    sub.add_parser("brief")
    p = sub.add_parser("list"); p.add_argument("kind", choices=["facts", "sources", "books", "requests", "notes", "media"])
    p.add_argument("--by", dest="lane_filter", help="only records filed by this lane")
    p.add_argument("--status"); p.add_argument("--book", help="only facts cited in this book")
    p.add_argument("--returned", action="store_true", help="only facts a reviewer returned")
    p = sub.add_parser("compare"); p.add_argument("--keys", nargs="*"); p.add_argument("--products", nargs="*")
    p.add_argument("--proposed", action="store_true", help="include facts not yet checked, marked with ?")
    p.add_argument("--width", type=int, default=160)
    p = sub.add_parser("guide"); p.add_argument("name")
    p = sub.add_parser("search"); p.add_argument("words", nargs="+")
    p = sub.add_parser("read"); p.add_argument("id"); p.add_argument("--specimen", action="store_true")
    p.add_argument("--offset", type=int, default=0, help="for a long source: where to go on reading, as its last page said")
    p = sub.add_parser("capture")
    p.add_argument("--url", required=True); p.add_argument("--file"); p.add_argument("--title", required=True)
    p.add_argument("--why", required=True); p.add_argument("--rating", type=int, choices=range(1, 6), required=True)
    p.add_argument("--read-via", default="library_copy"); p.add_argument("--specimen", action="store_true")
    p.add_argument("--again", action="store_true"); p.add_argument("--thin", action="store_true")
    p.add_argument("--describe", help="for an image: what is visibly in it")
    p.add_argument("--describe-file", help="the description in a file, which keeps $ signs and quotation marks intact")
    p = sub.add_parser("file"); p.add_argument("what", choices=["fact", "book", "note"])
    p.add_argument("--json"); p.add_argument("--file"); p.add_argument("--kind"); p.add_argument("--title")
    p.add_argument("--id"); p.add_argument("--chapter"); p.add_argument("--base-edition", type=int)
    p.add_argument("--dropped-reason"); p.add_argument("--text"); p.add_argument("--on")
    p.add_argument("--new-chapter", action="store_true")
    p = sub.add_parser("media"); p.add_argument("--file"); p.add_argument("--id"); p.add_argument("--title"); p.add_argument("--describe")
    p.add_argument("--collection"); p.add_argument("--tags", help="separated by commas"); p.add_argument("--book"); p.add_argument("--chapter")
    p.add_argument("--detach", action="store_true", help="with --book and --chapter: take it off that page")
    p = sub.add_parser("review"); p.add_argument("--fact"); p.add_argument("--verdict"); p.add_argument("--note")
    p.add_argument("--challenge", choices=["counter_evidence", "nothing_found"]); p.add_argument("--counter")
    p.add_argument("--source"); p.add_argument("--why")
    p.add_argument("--book"); p.add_argument("--passage"); p.add_argument("--result")
    p.add_argument("--retire", choices=["superseded", "redundant", "refuted"]); p.add_argument("--successor")
    p.add_argument("--rating", type=int, choices=range(1, 6), help="with --source and --why: change its rating after reading")
    p.add_argument("--description", choices=["supported", "altered"], help="with --source and --why: review an image's description")
    p = sub.add_parser("inquire"); p.add_argument("--id"); p.add_argument("--json"); p.add_argument("--notebook")
    p.add_argument("--state", choices=["open", "answered", "parked"])
    p.add_argument("--end-sitting", action="store_true", help="count this save as the end of a sitting")
    p = sub.add_parser("request"); p.add_argument("--new"); p.add_argument("--list", action="store_true")
    p.add_argument("--accept"); p.add_argument("--progress"); p.add_argument("--done"); p.add_argument("--decline")
    p.add_argument("--note")
    sub.add_parser("check")
    args = parser.parse_args(argv)
    if args.command == "init":
        cmd_init(args)
        return
    if not args.lib:
        fail("name the library folder with -L")
    if args.command != "check" and not args.lane:
        fail("name your lane with -l")
    lib = Library(args.lib, args.lane if args.command != "check" else None)
    lock = (lib.dir / ".lock").open("w")
    fcntl.flock(lock, fcntl.LOCK_EX)  # two calls at once would otherwise be given the same id
    {"brief": cmd_brief, "list": cmd_list, "compare": cmd_compare, "guide": cmd_guide, "search": cmd_search, "read": cmd_read, "capture": cmd_capture,
     "file": cmd_file, "media": cmd_media, "review": cmd_review, "inquire": cmd_inquire, "request": cmd_request,
     "check": cmd_check}[args.command](lib, args)


if __name__ == "__main__":
    main()
