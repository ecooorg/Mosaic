#!/usr/bin/env python3
"""Extract each supplied ImmoGR ZIP into a persistent subdirectory of manual_uploads."""
# The workflow commits these expanded files back into the repository.\n# Dedicated concurrency group ensures this extraction is not blocked by legacy indexing.\n# This script is also the trigger for the extraction-only workflow.
from pathlib import Path, PurePosixPath
import json, zipfile

ROOT = Path("data/immogr/archive/manual_uploads")
ARCHIVES = ("data.sqlite.zip", "buildings.geojson.zip", "other.zip")
MAX_TOTAL = 3 * 1024 * 1024 * 1024

def main():
    ROOT.mkdir(parents=True, exist_ok=True)
    report = {"destination": str(ROOT), "archives": [], "errors": []}
    for name in ARCHIVES:
        archive = ROOT / name
        if not archive.is_file():
            report["errors"].append({"archive": name, "error": "archive not found"})
            continue
        target = ROOT / archive.stem
        target.mkdir(parents=True, exist_ok=True)
        extracted, total = [], 0
        with zipfile.ZipFile(archive) as zf:
            for info in zf.infolist():
                if info.is_dir():
                    continue
                member = PurePosixPath(info.filename)
                if member.is_absolute() or ".." in member.parts:
                    raise ValueError(f"Unsafe ZIP member path in {name}: {info.filename}")
                if (info.external_attr >> 16) & 0o170000 == 0o120000:
                    raise ValueError(f"Symlink ZIP member refused in {name}: {info.filename}")
                total += info.file_size
                if total > MAX_TOTAL:
                    raise ValueError(f"Expanded archive exceeds 3 GiB limit: {name}")
                dest = target.joinpath(*member.parts)
                dest.parent.mkdir(parents=True, exist_ok=True)
                with zf.open(info) as src, dest.open("wb") as out:
                    while True:
                        chunk = src.read(1024 * 1024)
                        if not chunk:
                            break
                        out.write(chunk)
                extracted.append({"path": str(dest), "bytes": info.file_size})
        report["archives"].append({"archive": name, "destination": str(target), "files": len(extracted), "expanded_bytes": total, "members": extracted})
    (ROOT / "extraction-report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False))
    if report["errors"]:
        raise SystemExit(1)

if __name__ == "__main__":
    main()
