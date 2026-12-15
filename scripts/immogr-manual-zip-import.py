#!/usr/bin/env python3
"""Import owner-supplied ImmoGR ZIP exports into locality-scoped evidence files. Persistent raw extraction is performed first.

Processing note: archive SHA-256 is cached once per ZIP before record iteration; SQLite rows are streamed.

Raw ZIPs stay in manual_uploads. SQLite/GeoJSON are parsed on the runner; locality exports only
matched public-register facts and extracted PDF source files are committed.
"""
from __future__ import annotations
import csv, hashlib, json, os, re, shutil, sqlite3, tempfile, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ARCHIVE = ROOT / "data/immogr/archive"
UPLOADS = ARCHIVE / "manual_uploads"
INDEX = json.loads((ARCHIVE / "locality-index.json").read_text(encoding="utf-8"))
TARGETS = {x["id"]: x for x in INDEX.get("targets", [])}
SOURCE_URL = "https://www.gwr.admin.ch/de/data/supply/public_content.html"

def norm(s):
    return re.sub(r"[^a-z0-9]+", "", str(s or "").casefold().replace("ä","ae").replace("ö","oe").replace("ü","ue").replace("ß","ss"))

def get(row, *keys):
    lower = {str(k).lower(): v for k,v in row.items()}
    for key in keys:
        if key.lower() in lower and lower[key.lower()] not in (None, ""):
            return lower[key.lower()]
    return None

def table_columns(db, table):
    return [r[1] for r in db.execute(f'PRAGMA table_info("{table}")')]

def query_one(db, table, columns, value):
    if "EGID" not in columns or value in (None, ""):
        return {}
    row = db.execute(f'SELECT * FROM "{table}" WHERE EGID=? LIMIT 1', (value,)).fetchone()
    return dict(zip(columns, row)) if row else {}

def query_many(db, table, columns, key, value):
    if key not in columns or value in (None, ""):
        return []
    return (dict(zip(columns, row)) for row in db.execute(f'SELECT * FROM "{table}" WHERE "{key}"=?', (value,)))

def phrase(s):
    return re.sub(r"[^a-z0-9]+", " ", str(s or "").casefold().replace("ä","ae").replace("ö","oe").replace("ü","ue").replace("ß","ss")).strip()

LOCALITY_NAME_LOOKUP = {}
for _lid, _meta in TARGETS.items():
    for _name in [_lid, _meta.get("canonicalName", "")] + _meta.get("aliases", []):
        _key = phrase(_name)
        if _key:
            if _key in LOCALITY_NAME_LOOKUP and LOCALITY_NAME_LOOKUP[_key] != _lid:
                LOCALITY_NAME_LOOKUP[_key] = None
            else:
                LOCALITY_NAME_LOOKUP[_key] = _lid

def identify_locality(record):
    def match_text(text):
        normalized = " " + phrase(text) + " "
        hits = []
        for lid, meta in TARGETS.items():
            names = [lid, meta.get("canonicalName","")] + meta.get("aliases",[])
            for name in names:
                candidate = phrase(name)
                if candidate and (" " + candidate + " ") in normalized:
                    hits.append((len(candidate), lid))
        if not hits:
            return None
        longest = max(length for length, _ in hits)
        best = {lid for length, lid in hits if length == longest}
        return next(iter(best)) if len(best) == 1 else None

    preferred_keys = {"dplzname","placename","locality","localityname","ort","plzname"}
    preferred = [str(v) for k,v in record.items() if str(k).casefold() in preferred_keys and v not in (None,"")]
    for value in preferred:
        direct = LOCALITY_NAME_LOOKUP.get(phrase(value))
        if direct:
            return direct
    if preferred:
        found = match_text(" ".join(preferred))
        if found:
            return found
    all_text = " ".join(str(v) for v in record.values() if isinstance(v, (str,int,float)))
    found = match_text(all_text)
    if found:
        return found
    digits = re.findall(r"(?<!\d)(\d{4})(?!\d)", all_text)
    postcode_hits = [lid for lid, meta in TARGETS.items()
                     if any(code in digits for code in meta.get("postcodes", []))]
    return postcode_hits[0] if len(postcode_hits) == 1 else None

def main():
    if not UPLOADS.exists(): raise SystemExit("manual_uploads directory missing")
    zips = sorted(UPLOADS.glob("*.zip"))
    if not zips: raise SystemExit("No ZIP archives found in manual_uploads")
    stats = {"archives":[p.name for p in zips], "pdfs_extracted":0, "register_records":0, "matched_cards":0, "csv_join_records":0, "errors":[]}
    out = {lid:[] for lid in TARGETS}
    with tempfile.TemporaryDirectory(prefix="immogr-zip-") as td:
        temp = Path(td)
        for zp in zips:
            dest = temp / zp.stem
            dest.mkdir()
            archive_sha = hashlib.sha256(zp.read_bytes()).hexdigest()
            try:
                # Expand nested ZIPs too (some supplied bundles wrap the actual SQLite/GeoJSON).
                pending = [zp]
                extracted_roots = []
                while pending:
                    archive = pending.pop(0)
                    root = dest if archive == zp else archive.with_suffix("")
                    root.mkdir(parents=True, exist_ok=True)
                    extracted_roots.append(root)
                    with zipfile.ZipFile(archive) as zf:
                        for info in zf.infolist():
                            if info.is_dir(): continue
                            member = Path(info.filename)
                            if member.is_absolute() or ".." in member.parts or info.file_size > 500_000_000: continue
                            target = root / member
                            target.parent.mkdir(parents=True, exist_ok=True)
                            with zf.open(info) as src, target.open("wb") as dst: shutil.copyfileobj(src,dst)
                    # Nested archive extraction stays in temp; do not alter source ZIPs.
                    pending.extend(x for x in root.rglob("*.zip") if x != archive)
                # Preserve extracted PDFs in manual_uploads so the existing PDF extractor indexes them.
                for pdf in dest.rglob("*.pdf"):
                    lid = identify_locality({"address":str(pdf.relative_to(dest)), "filename":pdf.name})
                    if not lid:
                        # A locality directory in the ZIP path is an explicit assignment.
                        parts = [norm(p) for p in pdf.relative_to(dest).parts]
                        hits = [k for k in TARGETS if norm(k) in parts]
                        lid = hits[0] if len(hits)==1 else None
                    if lid:
                        safe = re.sub(r"[^A-Za-z0-9._-]+","_",pdf.name)[:140]
                        outpath = UPLOADS / f"{lid}_{zp.stem}_{safe}"
                        if not outpath.exists(): shutil.copy2(pdf,outpath)
                        stats["pdfs_extracted"] += 1
                # Read GWR SQLite databases regardless of archive filename.
                for dbpath in dest.rglob("*.sqlite"):
                    # The supplied tab-separated GWR tables cover the same entities and are
                    # already locality-joinable; avoid a full national SQLite scan when present.
                    if (UPLOADS / "other" / "eingang_entree_entrata.csv").is_file():
                        continue
                    db = sqlite3.connect(f"file:{dbpath}?mode=ro", uri=True)
                    try:
                        building_cols = table_columns(db,"building")
                        entrance_cols = table_columns(db,"entrance")
                        dwelling_cols = table_columns(db,"dwelling")
                        if not entrance_cols:
                            raise RuntimeError("SQLite export has no entrance table or expected schema")
                        # Push locality filtering into SQLite to avoid Python-scanning unrelated Swiss municipalities.
                        locality_names = sorted({str(v).casefold() for meta in TARGETS.values() for v in ([meta.get("canonicalName","")] + meta.get("aliases",[])) if v})
                        postcodes = sorted({str(v) for meta in TARGETS.values() for v in meta.get("postcodes",[]) if v})
                        clauses, params = [], []
                        if "DPLZNAME" in entrance_cols and locality_names:
                            clauses.append('lower("DPLZNAME") IN (' + ",".join("?" for _ in locality_names) + ")")
                            params.extend(locality_names)
                        if "DPLZ4" in entrance_cols and postcodes:
                            clauses.append('CAST("DPLZ4" AS TEXT) IN (' + ",".join("?" for _ in postcodes) + ")")
                            params.extend(postcodes)
                        sql = 'SELECT * FROM "entrance"' + ((" WHERE " + " OR ".join(clauses)) if clauses else "")
                        selected_entrances = []
                        matched_egids = set()
                        for raw in db.execute(sql, params):
                            entrance = dict(zip(entrance_cols, raw))
                            lid = identify_locality(entrance)
                            if not lid:
                                continue
                            egid = str(get(entrance,"EGID") or "")
                            selected_entrances.append((entrance,lid))
                            if egid:
                                matched_egids.add(egid)
                        # One sequential pass per related table avoids N+1 scans of a national register.
                        building_by_egid = {}
                        if building_cols and matched_egids:
                            for raw in db.execute('SELECT * FROM "building"'):
                                building = dict(zip(building_cols, raw))
                                egid = str(get(building,"EGID") or "")
                                if egid in matched_egids:
                                    building_by_egid[egid] = building
                        dwellings_by_egid = {}
                        if dwelling_cols and matched_egids:
                            for raw in db.execute('SELECT * FROM "dwelling"'):
                                dwelling = dict(zip(dwelling_cols, raw))
                                egid = str(get(dwelling,"EGID") or "")
                                if egid in matched_egids:
                                    dwellings_by_egid.setdefault(egid,[]).append(dwelling)
                        for e,lid in selected_entrances:
                            egid = str(get(e,"EGID") or "")
                            row = {**e, **building_by_egid.get(egid,{})}
                            linked = dwellings_by_egid.get(egid) or [None]
                            for d in linked:
                                rec = {
                                  "recordType":"official_gwr_public_register",
                                  "localityId":lid,
                                  "identity":{"EGID":egid or None,"EGAID":get(e,"EGAID"),"EWID":get(d or {},"EWID"),"EGRID":get(row,"EGRID")},
                                  "address":{"street":get(e,"STRNAME","streetName","street"),"houseNumber":get(e,"DEINR","houseNumber","buildingEntranceNo"),"postcode":get(e,"DPLZ4","postcode","swissZipCode"),"locality":get(e,"DPLZNAME","placeName","locality"),"eastLV95":get(e,"GKODE","eastLV95","EAST"),"northLV95":get(e,"GKODN","northLV95","NORTH")},
                                  "building":{"category":get(row,"GKAT","buildingCategory"),"class":get(row,"GKLAS","buildingClass"),"yearOfConstruction":get(row,"GBAUJ","yearOfConstruction"),"areaM2":get(row,"GAREA","surfaceAreaOfBuilding"),"floors":get(row,"GASTW","numberOfFloors")},
                                  "dwelling":{"rooms":get(d or {},"WAZIM","noOfHabitableRooms"),"areaM2":get(d or {},"WFL","surfaceAreaOfDwelling"),"floor":get(d or {},"WSTWK","floor"),"status":get(d or {},"WSTAT","dwellingStatus")},
                                  "source":{"publisher":"Swiss Federal Statistical Office (BFS)","dataset":"Federal Register of Buildings and Dwellings (GWR), public access level A","sourceUrl":SOURCE_URL,"archive":zp.name,"sha256":archive_sha},
                                  "evidenceStatus":"official_public_register_record"
                                }
                                out[lid].append(rec)
                                stats["register_records"] += 1
                        # GeoJSON is handled below using streaming text parsing only if small enough.
                    finally: db.close()
                # Join the supplied official tab-separated GWR tables by EGID.
                # This is the reliable locality-scoped source for entrance, building and dwelling facts.
                tsv_files = {p.name.lower(): p for p in dest.rglob("*.csv")}
                entrance_file = tsv_files.get("eingang_entree_entrata.csv")
                building_file = tsv_files.get("gebaeude_batiment_edificio.csv")
                dwelling_file = tsv_files.get("wohnung_logement_abitazione.csv")
                if entrance_file and building_file and dwelling_file:
                    entrances_by_egid = {}
                    for row in csv.DictReader(entrance_file.open("r", encoding="utf-8-sig", newline=""), delimiter="\t"):
                        lid = identify_locality(row)
                        egid = str(get(row, "EGID") or "")
                        if lid and egid:
                            entrances_by_egid.setdefault(egid, []).append((row, lid))
                    relevant_egids = set(entrances_by_egid)
                    buildings_by_egid = {}
                    with building_file.open("r", encoding="utf-8-sig", newline="") as handle:
                        for row in csv.DictReader(handle, delimiter="\t"):
                            egid = str(get(row, "EGID") or "")
                            if egid in relevant_egids:
                                buildings_by_egid[egid] = row
                    dwellings_by_egid = {}
                    with dwelling_file.open("r", encoding="utf-8-sig", newline="") as handle:
                        for row in csv.DictReader(handle, delimiter="\t"):
                            egid = str(get(row, "EGID") or "")
                            if egid in relevant_egids:
                                dwellings_by_egid.setdefault(egid, []).append(row)
                    for egid, entrance_rows in entrances_by_egid.items():
                        building = buildings_by_egid.get(egid, {})
                        linked_dwellings = dwellings_by_egid.get(egid) or [None]
                        for entrance, lid in entrance_rows:
                            for dwelling in linked_dwellings:
                                rec = {
                                  "recordType":"official_gwr_public_register",
                                  "localityId":lid,
                                  "identity":{"EGID":egid,"EGAID":get(entrance,"EGAID"),"EWID":get(dwelling or {},"EWID"),"EGRID":get(building,"EGRID")},
                                  "address":{"street":get(entrance,"STRNAME"),"houseNumber":get(entrance,"DEINR"),"postcode":get(entrance,"DPLZ4"),"locality":get(entrance,"DPLZNAME"),"eastLV95":get(entrance,"DKODE"),"northLV95":get(entrance,"DKODN")},
                                  "building":{"category":get(building,"GKAT"),"class":get(building,"GKLAS"),"yearOfConstruction":get(building,"GBAUJ"),"areaM2":get(building,"GAREA"),"floors":get(building,"GASTW")},
                                  "dwelling":{"rooms":get(dwelling or {},"WAZIM"),"areaM2":get(dwelling or {},"WAREA"),"floor":get(dwelling or {},"WSTWK"),"status":get(dwelling or {},"WSTAT")},
                                  "source":{"publisher":"Swiss Federal Statistical Office (BFS)","dataset":"Federal Register of Buildings and Dwellings (GWR), supplied tab-separated exports","sourceUrl":SOURCE_URL,"archive":zp.name,"sha256":archive_sha},
                                  "evidenceStatus":"official_public_register_record"
                                }
                                out[lid].append(rec)
                                stats["register_records"] += 1
                                stats["csv_join_records"] += 1
                # Import GeoJSON feature properties; keep locality-scoped source facts.
                for gj in list(dest.rglob("*.json")):
                    # The joined GWR TSVs already contain addresses, EGIDs and LV95 coordinates;
                    # avoid loading the redundant national GeoJSON dumps into memory.
                    if gj.name.lower() in ("manifest.json","metadata.json") or gj.stat().st_size > 50_000_000: continue
                    if gj.stat().st_size > 50_000_000: continue
                    try: data = json.loads(gj.read_text(encoding="utf-8"))
                    except (UnicodeDecodeError, json.JSONDecodeError): continue
                    if not isinstance(data, dict) or not isinstance(data.get("features"), list): continue
                    for feature in data.get("features",[]):
                        props = feature.get("properties") or {}
                        lid = identify_locality(props)
                        if not lid: continue
                        out[lid].append({"recordType":"official_building_geojson_feature","localityId":lid,"properties":props,"geometry":feature.get("geometry"),"source":{"publisher":"Swiss Federal Office of Topography (swisstopo) / supplied export","archive":zp.name,"sha256":hashlib.sha256(zp.read_bytes()).hexdigest()},"evidenceStatus":"official_public_register_record"})
                        stats["register_records"] += 1
            except Exception as exc:
                stats["errors"].append({"archive":zp.name,"error":str(exc)[:400]})
    # Write deterministic locality evidence files. Existing records are replaced by matching source archive digest.
    for lid, rows in out.items():
        if not rows: continue
        folder = ARCHIVE / lid / "official-registers"
        folder.mkdir(parents=True,exist_ok=True)
        target = folder / "manual-exports.jsonl"
        existing = []
        if target.exists():
            existing = [x for x in target.read_text(encoding="utf-8").splitlines() if x.strip()]
        digests = {hashlib.sha256((UPLOADS / a).read_bytes()).hexdigest() for a in stats["archives"]}
        retained=[]
        for line in existing:
            try:
                obj=json.loads(line)
                if obj.get("source",{}).get("sha256") not in digests: retained.append(line)
            except Exception: retained.append(line)
        merged = retained + [json.dumps(x,ensure_ascii=False,separators=(",",":")) for x in rows]
        target.write_text("\n".join(merged)+"\n",encoding="utf-8")
        # Enrich cards only when address match is exact and unique within this locality.
        propfile = ARCHIVE / lid / "properties.jsonl"
        if not propfile.exists(): continue
        cards=[json.loads(x) for x in propfile.read_text(encoding="utf-8").splitlines() if x.strip()]
        records=[x for x in rows if x.get("recordType")=="official_gwr_public_register"]
        for card in cards:
            address_value=card.get("address") or ""
            card_postcode=None
            if isinstance(address_value, dict):
                address_text=" ".join(str(address_value.get(k) or "") for k in ("street","houseNumber","postcode","locality"))
                card_postcode=norm(address_value.get("postcode")) or None
            else:
                address_text=str(address_value)
                postcode_match=re.search(r"(?<!\\d)(\\d{4})(?!\\d)", address_text)
                card_postcode=norm(postcode_match.group(1)) if postcode_match else None
            if not address_text: continue
            address_words=" "+phrase(address_text)+" "
            candidates=[]
            for rec in records:
                a=rec.get("address") or {}
                street=phrase(a.get("street"))
                house_number=phrase(a.get("houseNumber"))
                source_postcode=norm(a.get("postcode"))
                source_locality=phrase(a.get("locality"))
                # Address strings in existing cards often omit PLZ; street + exact house number
                # + locality-folder identity is sufficient, with PLZ enforced when supplied.
                if not street or not house_number: continue
                if " "+street+" " not in address_words or " "+house_number+" " not in address_words: continue
                if card_postcode and source_postcode != card_postcode: continue
                if rec.get("localityId") != lid: continue
                if source_locality and source_locality not in address_words and card.get("localityId") != lid: continue
                candidates.append(rec)
            # Multiple dwellings may share one entrance address. Match the unique EGID/EGAID
            # building entrance, but copy room/area values only when exactly one dwelling exists.
            by_entrance={}
            for rec in candidates:
                ident=rec.get("identity") or {}
                entrance_key=(ident.get("EGID"),ident.get("EGAID"))
                by_entrance.setdefault(entrance_key,[]).append(rec)
            if len(by_entrance)==1:
                entrance_rows=next(iter(by_entrance.values()))
                rec=entrance_rows[0]
                dwelling_by_id={str((x.get("identity") or {}).get("EWID")):x for x in entrance_rows if (x.get("identity") or {}).get("EWID") is not None}
                unique_dwelling=next(iter(dwelling_by_id.values())) if len(dwelling_by_id)==1 else None
                card["officialGwr"]={"identity":{"EGID":rec["identity"].get("EGID"),"EGAID":rec["identity"].get("EGAID"),"EGRID":rec["identity"].get("EGRID")},"building":rec["building"],"dwelling":(unique_dwelling or {}).get("dwelling"),"dwellingCount":len(dwelling_by_id),"source":rec["source"],"matchMethod":"exact_unique_full_address"}
                if unique_dwelling:
                    dw=unique_dwelling.get("dwelling") or {}
                    if not card.get("rooms") and dw.get("rooms") is not None: card["rooms"]=dw["rooms"]
                    if not card.get("areaSqm") and dw.get("areaM2") is not None: card["areaSqm"]=dw["areaM2"]
                stats["matched_cards"] += 1
        propfile.write_text("\n".join(json.dumps(x,ensure_ascii=False,separators=(",",":")) for x in cards)+"\n",encoding="utf-8")
    report = ARCHIVE / "manual-zip-import-report.json"
    report.write_text(json.dumps(stats,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps(stats,ensure_ascii=False))
    if stats["errors"]: raise SystemExit(1)

if __name__ == "__main__": main()
