"""The trial library's folder on disk, and the words its records may use."""

from __future__ import annotations

import datetime as dt
import json
import re
import sys
from pathlib import Path

HANDBOOK = Path(__file__).resolve().parent.parent
LABELS = {"verified", "source_claim", "inference", "hypothesis", "sentiment"}
EVIDENCE = {"quotation", "derivation", "absence", "observation"}
VERDICTS = {"supported", "altered", "overstated", "not_in_source", "contradicted",
            "false_absence", "wrong_label_or_scope", "could_not_check"}
IMAGE_TYPES = {".png", ".jpg", ".jpeg", ".webp", ".gif"}
TEXT_TYPES = {".md", ".txt", ".csv", ".json", ".yaml", ".html"}
READ_VIA = {"library_copy", "own_browser", "repository", "summary_tool", "snippet"}
BOOK_KINDS = {"study", "brief", "decision"}
CORRECTION_TITLE = re.compile(r"^(?:(?:final|second|third|further|more)\s+)?corrections?\b|^answering\b.*\breview\b|^(?:errata|erratum)\b", re.I)
DEFAULT_LANES = {"claude": "anthropic", "codex": "openai", "gemini": "google", "owner": "owner"}


def today() -> str:
    return dt.date.today().isoformat()


def fail(message: str) -> None:
    print(f"refused: {message}", file=sys.stderr)
    sys.exit(1)


def read_jsonl(path: Path) -> list[dict]:
    if not path.exists():
        return []
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def write_jsonl(path: Path, records: list[dict]) -> None:
    tmp = path.with_suffix(".tmp")
    tmp.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in records), encoding="utf-8")
    tmp.replace(path)


def next_id(records: list[dict], prefix: str) -> str:
    highest = 0
    for record in records:
        match = re.fullmatch(prefix + r"(\d+)", str(record.get("id", "")))
        if match:
            highest = max(highest, int(match.group(1)))
    return f"{prefix}{highest + 1:04d}"


class Library:
    def __init__(self, path: str, lane: str | None) -> None:
        self.dir = Path(path).expanduser().resolve()
        if not (self.dir / "library.json").exists():
            fail(f"{self.dir} is not a library folder; run `init` first")
        self.meta = json.loads((self.dir / "library.json").read_text())
        self.lane = lane
        if lane is not None and lane not in self.meta["lanes"]:
            fail(f"unknown lane {lane!r}; registered lanes: {', '.join(self.meta['lanes'])}")

    @property
    def family(self) -> str:
        return self.meta["lanes"][self.lane]

    def load(self, name: str) -> list[dict]:
        return read_jsonl(self.dir / f"{name}.jsonl")

    def save(self, name: str, records: list[dict]) -> None:
        write_jsonl(self.dir / f"{name}.jsonl", records)

    def log(self, action: str, ref: str) -> None:
        with (self.dir / "log.jsonl").open("a", encoding="utf-8") as handle:
            handle.write(json.dumps({"date": today(), "lane": self.lane, "action": action, "ref": ref}) + "\n")

    def source_text(self, source_id: str) -> str:
        path = self.dir / "sources" / f"{source_id}.txt"
        if not path.exists():
            fail(f"no stored copy for {source_id}")
        return path.read_text(encoding="utf-8")

    def media_text(self, item: dict) -> str:
        """What a plain text says. The server also reads PDF and Office files."""
        path = self.dir / "media" / item["file"]
        return path.read_text(encoding="utf-8", errors="replace") if path.suffix.lower() in TEXT_TYPES else ""
