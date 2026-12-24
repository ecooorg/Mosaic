#!/usr/bin/env python3
"""Copy GitHub Actions run logs into logs/<repository>/ of the private ecooorg/Mosaic-data, kept without a time limit.

Core C2: failed runs are kept in full (timestamps stripped), successful runs as a short summary (jobs, durations, test
counts, warnings and errors), cancelled and skipped runs as one header naming the run that replaced them; their log
archive is not downloaded. Nothing is ever pruned. Ported from ecooorg/Aether_Lab (.github/scripts/archive_workflow_logs.py).

Run by .github/workflows/archive-workflow-logs.yml. Standard library only; the GitHub API is reached through `gh api`
(GH_TOKEN with `actions: read` on the archived repository).

Layout under --root:
  workflow-logs/<workflow>/<YYYY-MM-DD>/<run_id>-a<attempt>-<conclusion>.<log|summary|header>.gz
  workflow-logs/_index/<YYYY-MM-DD>.tsv     one line per handled run attempt, by creation day
  workflow-logs/_state.json                 {"cursor": time}: every run created before the cursor has been handled
"""

from __future__ import annotations

import argparse
import gzip
import io
import json
import os
import re
import subprocess
import sys
import time
import zipfile
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any, Callable

TOP = "workflow-logs"
INDEX_FIELDS = ("run_id", "attempt", "workflow", "conclusion", "created_at", "outcome", "path", "bytes")
TIME_FORMAT = "%Y-%m-%dT%H:%M:%SZ"
MAX_LISTED = 1000  # the runs API returns at most 1000 results for a filtered query
STALE = timedelta(days=2)  # a run still not completed after this long no longer holds the cursor back
MAX_FAILURES = 3  # passes in which a download failed before the attempt is recorded as unavailable
README = """# workflow-logs

Written only by `ecooorg/Mosaic` `.github/workflows/archive-workflow-logs.yml`. Never edit by hand; nothing is deleted.

- `workflow-logs/<workflow>/<day>/<run_id>-a<attempt>-<conclusion>.log.gz`: full log of a failed run attempt.
  Successful runs are `.summary.gz`, cancelled and skipped runs `.header.gz`. Read with `zcat`.
- `workflow-logs/_index/<day>.tsv`: one line per run attempt created that day (UTC).
- `workflow-logs/_state.json`: the cursor and download failure counts.
"""


class ApiError(Exception):
    def __init__(self, message: str, gone: bool = False):
        super().__init__(message)
        self.gone = gone


def gh_api(path: str) -> bytes:
    proc = subprocess.run(["gh", "api", path], capture_output=True, timeout=300)
    if proc.returncode != 0:
        err = proc.stderr.decode("utf-8", "replace").strip()
        raise ApiError(f"{path}: {err[:300]}", gone=bool(re.search(r"HTTP (404|410)", err)))
    return proc.stdout


def parse_time(text: str) -> datetime:
    return datetime.strptime(text, TIME_FORMAT).replace(tzinfo=UTC)


def fmt_time(moment: datetime) -> str:
    return moment.astimezone(UTC).strftime(TIME_FORMAT)


def workflow_slug(run: dict[str, Any]) -> str:
    raw = Path(str(run.get("path") or "")).name.split("@")[0]
    stem = raw.rsplit(".", 1)[0] if raw.endswith((".yml", ".yaml")) else raw
    slug = re.sub(r"[^a-z0-9._-]+", "-", (stem or str(run.get("name") or "unknown")).lower()).strip("-.")
    return slug or "unknown"


def conclusion_of(run: dict[str, Any], attempt: int) -> str:
    if attempt != int(run.get("run_attempt") or 1):
        return "earlier-attempt"
    return re.sub(r"[^a-z_]+", "", str(run.get("conclusion") or "none")) or "none"


def render_log(run: dict[str, Any], attempt: int, archive: bytes) -> bytes:
    """Header with run metadata, then every top-level job log of the zip (the per-step folders repeat them): in full
    without timestamps for a failed run, as a per-job summary for a successful one."""
    summary = compact_kind(run, attempt) == "summary"
    header = header_lines(run, attempt) + (["log: summary (Core C2: successful run)"] if summary else [])
    out = io.StringIO()
    out.write("\n".join(header) + "\n")
    with zipfile.ZipFile(io.BytesIO(archive)) as bundle:
        members = [i for i in bundle.infolist() if "/" not in i.filename and not i.is_dir()]

        def order(info: zipfile.ZipInfo) -> tuple[int, str]:
            match = re.match(r"(\d+)_", info.filename)
            return (int(match.group(1)) if match else 1_000_000, info.filename)

        for info in sorted(members, key=order):
            out.write(f"\n===== {info.filename} =====\n")
            text = bundle.read(info).decode("utf-8", "replace")
            if summary:
                out.write("\n".join(summarize_job(text)) + "\n")
            else:
                out.write("\n".join(TIMESTAMP.sub("", line) for line in text.splitlines()) + "\n")
    return gzip.compress(out.getvalue().encode("utf-8"), compresslevel=9, mtime=0)


TIMESTAMP = re.compile(r"^\ufeff?\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z ?")
SUMMARY_LINE = re.compile(
    r"(##\[(warning|error)\]|::(warning|error)|\bwarning\b|\berror\b|\bfailed\b|\bpassed\b|Tests?\b.*\d|"
    r"Test Files|\d+ (passed|failed|skipped|errors?)|\bok \d+|# (pass|fail|tests)|Process completed with exit code)",
    re.IGNORECASE,
)
MAX_SUMMARY_LINES = 30  # per job


def compact_kind(run: dict[str, Any], attempt: int) -> str:
    conclusion = conclusion_of(run, attempt)
    if conclusion == "success":
        return "summary"
    if conclusion in ("cancelled", "skipped"):
        return "header"
    return "full"


def header_lines(run: dict[str, Any], attempt: int) -> list[str]:
    return [
        f"run_id: {run['id']}",
        f"attempt: {attempt}",
        f"workflow: {run.get('name')} ({run.get('path')})",
        f"event: {run.get('event')}",
        f"branch: {run.get('head_branch')}",
        f"sha: {run.get('head_sha')}",
        f"conclusion: {conclusion_of(run, attempt)}",
        f"created_at: {run.get('created_at')}",
        f"updated_at: {run.get('updated_at')}",
        f"url: {run.get('html_url')}",
    ]


def render_header(run: dict[str, Any], attempt: int, replaced_by: str) -> bytes:
    lines = header_lines(run, attempt) + [f"replaced_by: {replaced_by or 'unknown'}", "log: not kept (Core C2)"]
    return gzip.compress(("\n".join(lines) + "\n").encode("utf-8"), compresslevel=9, mtime=0)


def summarize_job(text: str) -> list[str]:
    stamps = [m.group(0).strip() for line in text.splitlines() if (m := TIMESTAMP.match(line))]
    duration = ""
    if len(stamps) >= 2:
        try:
            first = datetime.strptime(stamps[0][:19], "%Y-%m-%dT%H:%M:%S")
            last = datetime.strptime(stamps[-1][:19], "%Y-%m-%dT%H:%M:%S")
            duration = f"{int((last - first).total_seconds())} s"
        except ValueError:
            duration = ""
    picked = []
    for line in text.splitlines():
        line = TIMESTAMP.sub("", line).rstrip()
        if SUMMARY_LINE.search(line) and len(picked) < MAX_SUMMARY_LINES:
            picked.append("  " + line[:240])
    return [f"lines: {len(text.splitlines())}, duration: {duration or 'unknown'}"] + picked


class Archive:
    def __init__(self, root: Path):
        self.root = root
        self.top = root / TOP
        self.index: dict[str, dict[tuple[str, str], dict[str, str]]] = {}
        state_file = self.top / "_state.json"
        self.state: dict[str, Any] = json.loads(state_file.read_text("utf-8")) if state_file.exists() else {}
        self.state.setdefault("failures", {})
        self.dirty_days: set[str] = set()

    def day_index(self, day: str) -> dict[tuple[str, str], dict[str, str]]:
        if day not in self.index:
            rows: dict[tuple[str, str], dict[str, str]] = {}
            path = self.top / "_index" / f"{day}.tsv"
            if path.exists():
                for line in path.read_text("utf-8").splitlines()[1:]:
                    row = dict(zip(INDEX_FIELDS, line.split("\t")))
                    rows[(row["run_id"], row["attempt"])] = row
            self.index[day] = rows
        return self.index[day]

    def has(self, run: dict[str, Any], attempt: int) -> bool:
        return (str(run["id"]), str(attempt)) in self.day_index(run["created_at"][:10])

    def record(self, run: dict[str, Any], attempt: int, outcome: str, rel: str = "", size: int = 0) -> None:
        day = run["created_at"][:10]
        row = {
            "run_id": str(run["id"]),
            "attempt": str(attempt),
            "workflow": workflow_slug(run),
            "conclusion": conclusion_of(run, attempt),
            "created_at": run["created_at"],
            "outcome": re.sub(r"[\t\r\n]+", " ", outcome)[:200],
            "path": rel,
            "bytes": str(size),
        }
        self.day_index(day)[(row["run_id"], row["attempt"])] = row
        self.dirty_days.add(day)

    def store(self, run: dict[str, Any], attempt: int, data: bytes) -> str:
        suffix = {"full": "log", "summary": "summary", "header": "header"}[compact_kind(run, attempt)]
        name = f"{run['id']}-a{attempt}-{conclusion_of(run, attempt)}.{suffix}.gz"
        rel = f"{TOP}/{workflow_slug(run)}/{run['created_at'][:10]}/{name}"
        target = self.root / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        return rel

    def save(self) -> None:
        (self.top / "_index").mkdir(parents=True, exist_ok=True)
        for day in sorted(self.dirty_days):
            rows = sorted(self.index[day].values(), key=lambda r: (r["created_at"], int(r["run_id"]), int(r["attempt"])))
            lines = ["\t".join(INDEX_FIELDS)] + ["\t".join(r[f] for f in INDEX_FIELDS) for r in rows]
            (self.top / "_index" / f"{day}.tsv").write_text("\n".join(lines) + "\n", "utf-8")
        (self.top / "_state.json").write_text(json.dumps(self.state, indent=1, sort_keys=True) + "\n", "utf-8")
        readme = self.root / "README.md"
        if not readme.exists():
            readme.write_text(README, "utf-8")


def list_window(api: Callable[[str], bytes], repo: str, start: datetime, end: datetime) -> tuple[list[dict], int]:
    runs: list[dict] = []
    total = 0
    page = 1
    while True:
        query = f"created={fmt_time(start)}..{fmt_time(end)}&per_page=100&page={page}&exclude_pull_requests=true"
        body = json.loads(api(f"repos/{repo}/actions/runs?{query}"))
        total = int(body.get("total_count") or 0)
        if total > MAX_LISTED:
            return [], total
        batch = body.get("workflow_runs") or []
        runs.extend(batch)
        if len(batch) < 100 or len(runs) >= total:
            return runs, total
        page += 1


def replacements(runs: list[dict]) -> dict[Any, str]:
    """For each cancelled or skipped run: the id of the next run of the same workflow on the same branch."""
    out: dict[Any, str] = {}
    ordered = sorted(runs, key=lambda r: (r["created_at"], r["id"]))
    for i, run in enumerate(ordered):
        if run.get("conclusion") not in ("cancelled", "skipped"):
            continue
        for later in ordered[i + 1 :]:
            if later.get("workflow_id") == run.get("workflow_id") and later.get("head_branch") == run.get("head_branch"):
                out[run["id"]] = str(later["id"])
                break
    return out


def run_pass(
    archive: Archive,
    repo: str,
    api: Callable[[str], bytes],
    now: datetime,
    max_runs: int,
    backfill_days: int,
    deadline: float,
    clock: Callable[[], float] = time.monotonic,
) -> dict[str, int]:
    stats = {"archived": 0, "unavailable": 0, "failed": 0, "windows": 0}
    cursor = parse_time(archive.state["cursor"]) if archive.state.get("cursor") else now - timedelta(days=backfill_days)
    span = timedelta(hours=6)
    budget = max_runs
    while cursor < now:
        end = min(cursor + span, now)
        runs, total = list_window(api, repo, cursor, end)
        stats["windows"] += 1
        if total > MAX_LISTED:
            if span <= timedelta(minutes=2):
                raise RuntimeError(f"more than {MAX_LISTED} runs within two minutes at {fmt_time(cursor)}")
            span /= 2
            continue
        hold: datetime | None = None
        stop = False
        replaced = replacements(runs)
        for run in sorted(runs, key=lambda r: (r["created_at"], r["id"])):
            created = parse_time(run["created_at"])
            if run.get("status") != "completed":
                if now - created < STALE:
                    hold = created if hold is None else min(hold, created)
                continue
            for attempt in range(1, int(run.get("run_attempt") or 1) + 1):
                if archive.has(run, attempt):
                    continue
                if budget <= 0 or clock() > deadline:
                    hold = created if hold is None else min(hold, created)
                    stop = True
                    break
                if compact_kind(run, attempt) == "header":
                    blob = render_header(run, attempt, replaced.get(run["id"], ""))
                    rel = archive.store(run, attempt, blob)
                    archive.record(run, attempt, "archived", rel, len(blob))
                    stats["archived"] += 1
                    continue
                budget -= 1
                key = f"{run['id']}-a{attempt}"
                latest = attempt == int(run.get("run_attempt") or 1)
                path = f"repos/{repo}/actions/runs/{run['id']}" + ("/logs" if latest else f"/attempts/{attempt}/logs")
                try:
                    data = api(path)
                    blob = render_log(run, attempt, data)
                except ApiError as exc:
                    if exc.gone:
                        archive.record(run, attempt, "unavailable: logs expired or deleted (HTTP 404/410)")
                        stats["unavailable"] += 1
                        continue
                    failures = archive.state["failures"]
                    failures[key] = int(failures.get(key, 0)) + 1
                    stats["failed"] += 1
                    if failures[key] >= MAX_FAILURES:
                        archive.record(run, attempt, f"unavailable: {exc}")
                        failures.pop(key, None)
                        stats["unavailable"] += 1
                        continue
                    hold = created if hold is None else min(hold, created)
                    continue
                except zipfile.BadZipFile:
                    archive.record(run, attempt, "unavailable: log archive is not a zip file")
                    stats["unavailable"] += 1
                    continue
                rel = archive.store(run, attempt, blob)
                archive.record(run, attempt, "archived", rel, len(blob))
                archive.state["failures"].pop(key, None)
                stats["archived"] += 1
            if stop:
                break
        if hold is not None:
            cursor = max(cursor, hold)
            break
        cursor = end
        if total < MAX_LISTED // 4:
            span = min(span * 2, timedelta(days=1))
    archive.state["cursor"] = fmt_time(cursor)
    return stats


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--repo", required=True)
    parser.add_argument("--root", required=True, type=Path)
    parser.add_argument("--max-runs", type=int, default=500, help="most run attempts to download in one pass")
    parser.add_argument("--backfill-days", type=int, default=90, help="where the first pass starts")
    parser.add_argument("--time-budget", type=int, default=2400, help="seconds before the pass stops downloading")
    args = parser.parse_args(argv)
    archive = Archive(args.root)
    stats = run_pass(
        archive,
        args.repo,
        gh_api,
        datetime.now(UTC),
        args.max_runs,
        args.backfill_days,
        time.monotonic() + args.time_budget,
    )
    archive.save()
    line = f"archived {stats['archived']}, unavailable {stats['unavailable']}, failed downloads {stats['failed']}, "
    line += f"windows {stats['windows']}, cursor {archive.state['cursor']}"
    print(line)
    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a", encoding="utf-8") as handle:
            handle.write(f"## Workflow log archive\n\n{line}\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
