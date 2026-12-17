"""The tools researchers work together through: review, inquire and request."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from trial_store import VERDICTS, Library, fail, next_id, today
from trial_text import NOTEBOOK_HEADINGS, check_notebook, injected


def cmd_review(lib: Library, args: argparse.Namespace) -> None:
    if args.source:
        sources = lib.load("sources")
        source = next((s for s in sources if s["id"] == args.source), None)
        if not source or not args.why:
            fail("a verdict on a source needs an existing --source and --why in your own words")
        if args.description:
            source["description_review"] = {"lane": lib.lane, "verdict": args.description, "note": args.why, "date": today()}
            lib.save("sources", sources)
            print(f"{source['id']}: description {args.description}")
            return
        if args.rating:
            source["rating"], source["rating_why"] = args.rating, args.why
            lib.save("sources", sources)
            print(f"{source['id']} is now rated {args.rating}")
            return
        source["status"], source["suspicious_why"] = "suspicious", args.why
        lib.save("sources", sources)
        print(f"{source['id']} marked suspicious")
        return
    if args.book:
        books = lib.load("books")
        book = next((b for b in books if b["id"] == args.book), None)
        if not book:
            fail(f"no book {args.book}")
        if args.result:
            if args.result not in ("pass", "revise", "unreliable"):
                fail("--result is pass, revise or unreliable")
            book["result"] = {"lane": lib.lane, "result": args.result, "edition": book["edition"], "note": args.note, "date": today()}
        elif args.passage and args.note:
            book.setdefault("passage_reviews", []).append({"lane": lib.lane, "edition": book["edition"], "passage": args.passage,
                                                           "verdict": args.verdict or "fails", "note": args.note, "date": today()})
        else:
            fail("review a book with --passage and --note for one failing passage, or --result for the whole book")
        lib.save("books", books)
        print(f"{book['id']}: recorded")
        return
    facts = lib.load("facts")
    fact = next((f for f in facts if f["id"] == args.fact), None)
    if not fact:
        fail(f"no fact {args.fact}")
    if args.retire:
        if args.retire == "superseded" and not args.successor:
            fail("retiring a fact as superseded needs --successor, the fact that replaces it")
        fact["status"], fact["retired_as"], fact["successor"] = "retired", args.retire, args.successor
        fact["verdicts"].append({"lane": lib.lane, "retired": args.retire, "successor": args.successor, "note": args.note, "date": today()})
        lib.save("facts", facts)
        books = lib.load("books")
        for book in books:
            if f"[^{fact['id']}]" in (lib.dir / "books" / book["file"]).read_text(encoding="utf-8"):
                book["needs_revision"] = f"cites retired fact {fact['id']}"
        lib.save("books", books)
        print(f"{fact['id']} is retired as {args.retire}" + (f", replaced by {args.successor}" if args.successor else ""))
        return
    if args.challenge:
        if args.challenge == "counter_evidence":
            counter = next((f for f in facts if f["id"] == args.counter), None)
            if not counter or counter["evidence"].get("source") in {fact["evidence"].get("source")}:
                fail("counter-evidence needs --counter, a fact resting on a source not already attached")
            fact["challenge"] = f"challenged, counter-evidence found ({counter['id']})"
            if counter["status"] == "checked":
                fact["status"] = "contested"
        else:
            if not args.note:
                fail("'nothing found' needs --note: the queries and places you tried")
            fact["challenge"] = "challenged, nothing found"
        fact["verdicts"].append({"lane": lib.lane, "challenge": args.challenge, "note": args.note, "date": today()})
    else:
        if args.verdict not in VERDICTS:
            fail(f"--verdict must be one of {sorted(VERDICTS)}")
        if args.verdict != "supported" and not args.note:
            fail("any verdict but 'supported' needs --note: what the source says")
        fact["verdicts"].append({"lane": lib.lane, "verdict": args.verdict, "note": args.note, "date": today()})
        if args.verdict == "supported":
            fact["status"] = "checked"
        elif args.verdict == "false_absence":
            counter = next((f for f in facts if f["id"] == args.counter), None)
            if not counter:
                fail("false_absence needs --counter, the fact you filed for what you found")
            if counter["status"] == "checked":  # only a checked counter-fact retires the absence
                fact["status"], fact["retired_as"] = "retired", "refuted"
    lib.save("facts", facts)
    if fact["status"] == "retired":
        books = lib.load("books")
        for book in books:
            if f"[^{fact['id']}]" in (lib.dir / "books" / book["file"]).read_text(encoding="utf-8"):
                book["needs_revision"] = f"cites retired fact {fact['id']}"
        lib.save("books", books)
    lib.log("review", fact["id"])
    print(f"{fact['id']} is now {fact['status']} ({fact['challenge']})")


def cmd_inquire(lib: Library, args: argparse.Namespace) -> None:
    folder = lib.dir / "inquiries"
    if args.id is None:
        try:
            statement = json.loads(args.json)
        except (TypeError, json.JSONDecodeError):
            fail("opening an inquiry needs --json with objective, decision, seeds and stop")
        for field in ("objective", "decision"):
            if not statement.get(field):
                fail(f"an inquiry's statement needs {field!r}")
        if not isinstance(statement.get("budget", 40), int):
            fail("budget is a whole number of sittings, such as 1 or 40; put a time limit in 'stop'")
        existing = [{"id": p.stem} for p in folder.glob("I*.json")]
        iid = next_id(existing, "I")
        statement.update({"id": iid, "state": "open", "opened_by": lib.lane, "opened": today(), "sittings": 0,
                          "budget": statement.get("budget", 40),
                          "notebook": "\n\n".join(NOTEBOOK_HEADINGS) + "\n"})
        (folder / f"{iid}.json").write_text(json.dumps(statement, indent=2, ensure_ascii=False))
        print(f"{iid} opened. Its statement is now fixed; write the notebook with --id {iid} --notebook FILE")
        return
    path = folder / f"{args.id}.json"
    if not path.exists():
        fail(f"no inquiry {args.id}")
    inquiry = json.loads(path.read_text())
    if args.json:
        fail("an inquiry's statement is fixed when it is opened; only the owner changes it")
    if args.notebook:
        text = Path(args.notebook).read_text(encoding="utf-8")
        problems = check_notebook(text)
        if problems:
            fail("; ".join(problems))
        inquiry["notebook"] = text
        if args.end_sitting:
            inquiry["sittings"] += 1
    if args.state:
        inquiry["state"] = args.state
    path.write_text(json.dumps(inquiry, indent=2, ensure_ascii=False))
    budget = inquiry["budget"] if isinstance(inquiry["budget"], int) else 40
    advice = "STOP: the budget is spent" if inquiry["sittings"] >= budget else "continue"
    print(f"{args.id}: state {inquiry['state']}, sitting {inquiry['sittings']} of {budget}; {advice}")


def cmd_request(lib: Library, args: argparse.Namespace) -> None:
    requests = lib.load("requests")
    if args.new:
        try:
            body = json.loads(args.new)
        except json.JSONDecodeError as exc:
            fail(f"--new is not valid JSON ({exc.msg})")
        for field in ("to", "kind", "what", "done_when"):
            if not body.get(field):
                fail(f"a request needs {field!r}")
        bad = injected(body["what"])
        if bad:
            fail(f"the request contains {bad!r}, which reads like an instruction. Ask for library work in plain words")
        body.update({"id": next_id(requests, "R"), "from": lib.lane, "from_family": lib.family,
                     "status": "open", "date": today(), "notes": []})
        requests.append(body)
        lib.save("requests", requests)
        print(body["id"])
        return
    if args.list:
        for r in requests:
            print(f"{r['id']} [{r['kind']}, {r['status']}] {r['from']} -> {r['to']}: {r['what'][:90]}")
        return
    request = next((r for r in requests if r["id"] == (args.accept or args.done or args.decline or args.progress)), None)
    if not request:
        fail("name an existing request with --accept, --progress, --done or --decline")
    if args.accept:
        if request["status"] != "open":
            fail(f"{request['id']} is {request['status']}")
        request.update({"status": "accepted", "accepted_by": lib.lane})
    elif args.progress:
        request["notes"].append({"lane": lib.lane, "date": today(), "note": args.note})
    elif args.decline:
        request["notes"].append({"lane": lib.lane, "date": today(), "note": "declined: " + (args.note or "")})
    else:
        if request.get("accepted_by") != lib.lane:
            fail(f"{request['id']} was not accepted by {lib.lane}; accept it before completing it")
        if not args.note or "STATUS:" not in args.note:
            fail("complete a request with --note in the handbook's form, beginning 'STATUS:'")
        request.update({"status": "done", "result": args.note})
    lib.save("requests", requests)
    if args.progress:
        print(f"{request['id']}: progress note recorded")
    elif args.decline:
        print(f"{request['id']}: your decline is recorded; the request stays open for another lane")
    else:
        print(f"{request['id']} is {request['status']}")
