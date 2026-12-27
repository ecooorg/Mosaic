#!/usr/bin/env python3
"""Download public GWR level-A records for ImmoGR target localities.

Only public building/address/dwelling facts are retained. No owner or person data
is requested or inferred. Requests are locality-scoped and throttled below the
published MADD limit (20 requests/minute).
"""
from __future__ import annotations

import gzip
import hashlib
import json
import os
import re
import sys
import unicodedata
import time
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
INDEX = ROOT / "data/immogr/archive/locality-index.json"
OUT_DIR = ROOT / "data/immogr/enrichment/official"
OUT_JSONL_GZ = OUT_DIR / "gwr-units.jsonl.gz"
OUT_MANIFEST = OUT_DIR / "manifest.json"
REGISTRY = ROOT / "data/immogr/registry/properties.jsonl"
OUT_REVIEW = ROOT / "data/immogr/enrichment/review/gwr-property-candidates.jsonl"
ENDPOINT = "https://madd.bfs.admin.ch/eCH-0206"
SOURCE_PAGE = "https://www.gwr.admin.ch/de/data/supply/public_content.html"
SOURCE_DATA = "https://madd.bfs.admin.ch/eCH-0206"
NS = "http://www.ech.ch/xmlns/eCH-0206/2"
PREFIX = "{%s}" % NS
PLACE_PATH = (
    "/eCH-0206:maddResponse/eCH-0206:buildingList/"
    "eCH-0206:buildingItem/eCH-0206:buildingEntranceList/"
    "eCH-0206:buildingEntranceItem/eCH-0206:buildingEntrance/"
    "eCH-0206:locality/eCH-0206:placeName"
)


def local(tag: str) -> str:
    return tag.rsplit("}", 1)[-1]


def child(node: ET.Element | None, name: str) -> ET.Element | None:
    if node is None:
        return None
    return next((x for x in list(node) if local(x.tag) == name), None)


def value(node: ET.Element | None, name: str) -> str | None:
    item = child(node, name)
    if item is None or item.text is None:
        return None
    result = item.text.strip()
    return result or None


def nested_value(node: ET.Element | None, path: tuple[str, ...]) -> str | None:
    cur = node
    for part in path:
        cur = child(cur, part)
        if cur is None:
            return None
    if cur.text is None:
        return None
    result = cur.text.strip()
    return result or None


# Where the register files an address under another place name than the locality list.
PLACE_NAMES = {
    "flims": ["Flims Dorf", "Flims Waldhaus", "Fidaz"],
    "laax": ["Laax GR", "Laax GR 2"],
    "lenzerheide": ["Lenzerheide/Lai"],
    "malans": ["Malans GR"],
    "domleschg": ["Paspels", "Tomils", "Almens"],
    "reichenau": ["Reichenau GR"],
}


def place_names(locality_id: str, locality_name: str) -> list[str]:
    return [locality_name, *PLACE_NAMES.get(locality_id, [])]


def request_xml(locality: str) -> bytes:
    # eCH-0206 namespace and XPath follow the official MADD advanced-query example.
    escaped = (locality.replace("&", "&amp;").replace("<", "&lt;")
               .replace(">", "&gt;"))
    return f'''<?xml version="1.0" encoding="UTF-8"?>
<eCH-0206:maddRequest
 xmlns:eCH-0058="http://www.ech.ch/xmlns/eCH-0058/5"
 xmlns:eCH-0206="http://www.ech.ch/xmlns/eCH-0206/2"
 xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
 <eCH-0206:requestHeader>
  <eCH-0206:messageId>immogr-public-gwr</eCH-0206:messageId>
  <eCH-0206:businessReferenceId>BFS/OFS/UST</eCH-0206:businessReferenceId>
  <eCH-0206:requestingApplication>
   <eCH-0058:manufacturer>ecooorg</eCH-0058:manufacturer>
   <eCH-0058:product>ImmoGR public data enrichment</eCH-0058:product>
   <eCH-0058:productVersion>1.0</eCH-0058:productVersion>
  </eCH-0206:requestingApplication>
  <eCH-0206:comment>Public level-A records for locality {escaped}</eCH-0206:comment>
  <eCH-0206:requestDate>{datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00","Z")}</eCH-0206:requestDate>
 </eCH-0206:requestHeader>
 <eCH-0206:requestContext>building</eCH-0206:requestContext>
 <eCH-0206:requestQuery>
  <eCH-0206:condition>
   <eCH-0206:attributePath>{PLACE_PATH}</eCH-0206:attributePath>
   <eCH-0206:operator>equalTo</eCH-0206:operator>
   <eCH-0206:attributeValue>{escaped}</eCH-0206:attributeValue>
  </eCH-0206:condition>
 </eCH-0206:requestQuery>
</eCH-0206:maddRequest>'''.encode("utf-8")


def post_madd(locality: str) -> ET.Element:
    req = urllib.request.Request(
        ENDPOINT, data=request_xml(locality),
        headers={"Content-Type": "text/xml; charset=utf-8", "Accept": "application/xml"},
        method="POST",
    )
    last_error = None
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=90) as response:
                payload = response.read(40 * 1024 * 1024 + 1)
            if len(payload) > 40 * 1024 * 1024:
                raise RuntimeError("MADD response exceeded 40 MiB safety limit")
            root = ET.fromstring(payload)
            status = value(root, "status")
            status_code = nested_value(root, ("status", "code"))
            if status_code == "101":
                return root  # valid exact-name query with no matching objects
            if status_code and status_code != "100":
                raise RuntimeError(f"MADD status {status_code}: {nested_value(root, ('status','message'))}")
            return root
        except urllib.error.HTTPError as exc:
            last_error = exc
            if exc.code not in (429, 500, 502, 503, 504):
                raise
            time.sleep(min(30, 4 * (attempt + 1)))
        except (urllib.error.URLError, TimeoutError) as exc:
            last_error = exc
            time.sleep(min(30, 4 * (attempt + 1)))
    raise RuntimeError(f"MADD request failed for {locality}: {last_error}")


def records_from_response(root: ET.Element, locality_id: str, locality_name: str,
                          retrieved_at: str) -> list[dict]:
    records: list[dict] = []
    buildings = next((x for x in root.iter() if local(x.tag) == "buildingList"), None)
    if buildings is None:
        return records
    for building_item in (x for x in list(buildings) if local(x.tag) == "buildingItem"):
        egid = value(building_item, "EGID")
        building = child(building_item, "building")
        building_facts = {
            "buildingStatus": value(building, "buildingStatus"),
            "buildingCategory": value(building, "buildingCategory"),
            "buildingClass": value(building, "buildingClass"),
            "yearOfConstruction": nested_value(building, ("dateOfConstruction", "dateOfConstruction")),
            "buildingAreaM2": value(building, "surfaceAreaOfBuilding"),
            "numberOfFloors": value(building, "numberOfFloors"),
        }
        realestate = next((x for x in building_item.iter() if local(x.tag) == "realestateIdentificationItem"), None)
        egrid = value(realestate, "EGRID")
        parcel = value(realestate, "number")
        entrances = child(building_item, "buildingEntranceList")
        if entrances is None:
            continue
        for entrance_item in (x for x in list(entrances) if local(x.tag) == "buildingEntranceItem"):
            entrance = child(entrance_item, "buildingEntrance")
            if entrance is None:
                continue
            locality = child(entrance, "locality")
            street = child(entrance, "street")
            street_name = None
            if street is not None:
                for sn in street.iter():
                    if local(sn.tag) == "descriptionLong" and sn.text:
                        street_name = sn.text.strip()
                        break
            address = {
                "street": street_name,
                "houseNumber": value(entrance, "buildingEntranceNo"),
                "postcode": value(locality, "swissZipCode"),
                "locality": value(locality, "placeName") or locality_name,
                "eastLV95": nested_value(entrance, ("coordinates", "east")),
                "northLV95": nested_value(entrance, ("coordinates", "north")),
                "isOfficialAddress": value(entrance, "isOfficialAddress"),
            }
            dwelling_list = child(entrance_item, "dwellingList")
            dwellings = ([x for x in list(dwelling_list) if local(x.tag) == "dwellingItem"]
                         if dwelling_list is not None else [])
            if not dwellings:
                dwellings = [None]
            for dwelling_item in dwellings:
                ew_id = value(dwelling_item, "EWID") if dwelling_item is not None else None
                dwelling = child(dwelling_item, "dwelling") if dwelling_item is not None else None
                facts = {
                    "yearOfConstruction": value(dwelling, "yearOfConstruction"),
                    "rooms": value(dwelling, "noOfHabitableRooms"),
                    "areaM2": value(dwelling, "surfaceAreaOfDwelling"),
                    "floorCode": value(dwelling, "floor"),
                    "multipleFloor": value(dwelling, "multipleFloor"),
                    "kitchen": value(dwelling, "kitchen"),
                    "dwellingStatus": value(dwelling, "dwellingStatus"),
                }
                records.append({
                    "schemaVersion": 1,
                    "recordType": "gwr_dwelling" if ew_id is not None else "gwr_building_entrance",
                    "localityId": locality_id,
                    "localityName": locality_name,
                    "identity": {"EGID": egid, "EGAID": value(entrance, "EGAID"), "EWID": ew_id, "EGRID": egrid, "parcelNumber": parcel},
                    "address": address,
                    "building": building_facts,
                    "dwelling": facts,
                    "source": {
                        "publisher": "Swiss Federal Statistical Office (BFS)",
                        "dataset": "Federal Register of Buildings and Dwellings (GWR), public access level A",
                        "sourceUrl": SOURCE_PAGE,
                        "apiUrl": SOURCE_DATA,
                        "retrievedAt": retrieved_at,
                        "matchingMethod": "exact locality name via public MADD advanced query",
                    },
                    "evidenceStatus": "official_public_register_record",
                })
    return records



ADDRESS_PATTERN = re.compile(
    r"^\s*(?P<street>.+?)\s+(?P<number>\d+[A-Za-z]?(?:\s*[/\-]\s*\d+[A-Za-z]?)?)"
    r"\s*,?\s*(?P<postcode>\d{4})\s+(?P<locality>.+?)\s*$"
)


def normalize_address_part(value: object) -> str:
    text = unicodedata.normalize("NFKC", str(value or "")).casefold()
    text = "".join(ch for ch in unicodedata.normalize("NFKD", text)
                   if not unicodedata.combining(ch))
    return re.sub(r"[^a-z0-9]", "", text)


def parse_property_address(value: object) -> dict | None:
    if isinstance(value, dict):
        street = value.get("street") or value.get("streetName")
        number = value.get("houseNumber") or value.get("number")
        postcode = value.get("postcode") or value.get("postalCode")
        locality = value.get("locality")
    elif isinstance(value, str):
        match = ADDRESS_PATTERN.match(value)
        if not match:
            return None
        street, number, postcode, locality = (
            match.group("street"), match.group("number"),
            match.group("postcode"), match.group("locality"))
    else:
        return None
    if not all((street, number, postcode)):
        return None
    return {"street": str(street).strip(), "houseNumber": str(number).strip(),
            "postcode": str(postcode).strip(), "locality": str(locality or "").strip()}


def address_key(locality_id: str, address: dict | None) -> tuple | None:
    if not address:
        return None
    parts = (locality_id, address.get("postcode"), address.get("street"),
             address.get("houseNumber"))
    if not all(parts):
        return None
    return (str(locality_id), normalize_address_part(parts[1]),
            normalize_address_part(parts[2]), normalize_address_part(parts[3]))


def build_property_review_rows(properties: list[dict], gwr_records: list[dict],
                               retrieved_at: str) -> tuple[list[dict], dict]:
    """Build a separate, non-canonical exact-address GWR candidate file."""
    gwr_by_address: dict[tuple, list[dict]] = {}
    for record in gwr_records:
        address = record.get("address")
        key = address_key(record.get("localityId", ""),
                          address if isinstance(address, dict) else None)
        if key:
            gwr_by_address.setdefault(key, []).append(record)
    output = []
    counts = {"totalProperties": len(properties), "addressParseable": 0,
              "exactBuildingEntranceMatches": 0, "multipleDwellingCandidateAddresses": 0,
              "buildingOnlyMatches": 0, "noExactAddressMatch": 0, "addressNotParseable": 0}
    for prop in properties:
        parsed = parse_property_address(prop.get("address"))
        key = address_key(str(prop.get("localityId") or ""), parsed)
        candidates = gwr_by_address.get(key, []) if key else []
        if parsed:
            counts["addressParseable"] += 1
        if not parsed:
            status = "ADDRESS_NOT_PARSEABLE"
            counts["addressNotParseable"] += 1
        elif not candidates:
            status = "NO_EXACT_GWR_ADDRESS_MATCH"
            counts["noExactAddressMatch"] += 1
        else:
            counts["exactBuildingEntranceMatches"] += 1
            has_dwelling = any(x.get("recordType") == "gwr_dwelling" for x in candidates)
            if has_dwelling and len(candidates) > 1:
                status = "EXACT_BUILDING_ENTRANCE_MATCH_MULTIPLE_DWELLING_CANDIDATES"
                counts["multipleDwellingCandidateAddresses"] += 1
            elif has_dwelling:
                status = "EXACT_BUILDING_ENTRANCE_MATCH_DWELLING_DATA_AVAILABLE"
            else:
                status = "EXACT_BUILDING_ENTRANCE_MATCH_BUILDING_ONLY"
                counts["buildingOnlyMatches"] += 1
        output.append({
            "schemaVersion": 1, "recordType": "property_gwr_review",
            "propertyId": prop.get("propertyId"), "localityId": prop.get("localityId"),
            "displayName": prop.get("displayName"), "registryAddress": prop.get("address"),
            "registryRooms": prop.get("rooms"), "registryAreaSqm": prop.get("areaSqm"),
            "parsedAddress": parsed, "matchStatus": status,
            "unitAttribution": "NOT_ESTABLISHED", "candidateCount": len(candidates),
            "candidates": candidates, "existingOfficialGwr": prop.get("officialGwr"),
            "retrievedAt": retrieved_at,
            "source": {"publisher": "Swiss Federal Statistical Office (BFS)",
                       "dataset": "Federal Register of Buildings and Dwellings (GWR), public access level A",
                       "sourceUrl": SOURCE_PAGE, "apiUrl": SOURCE_DATA,
                       "matchingMethod": "Exact localityId, postcode, normalized street name and house number"},
            "reviewNote": (
                "Building/address match is not proof of an individual dwelling match or ownership. "
                "All candidate dwelling rows are retained; no canonical property field is changed."
                if candidates else
                "No exact address match in this GWR snapshot. This is not evidence that the property or building is absent."
            ),
        })
    return output, counts


def write_property_review(properties: list[dict], gwr_records: list[dict],
                          retrieved_at: str) -> dict:
    rows, counts = build_property_review_rows(properties, gwr_records, retrieved_at)
    OUT_REVIEW.parent.mkdir(parents=True, exist_ok=True)
    with OUT_REVIEW.open("w", encoding="utf-8", newline="\n") as stream:
        for row in rows:
            stream.write(json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n")
    counts["file"] = str(OUT_REVIEW.relative_to(ROOT))
    counts["unitAttribution"] = "NOT_ESTABLISHED for every row"
    return counts


def main() -> int:
    index = json.loads(INDEX.read_text(encoding="utf-8"))
    targets = index.get("targets", [])
    if not targets:
        raise RuntimeError("No target localities found in locality-index.json")
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    retrieved_at = datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    all_records: dict[tuple, dict] = {}
    locality_stats = []
    errors = []
    for number, target in enumerate(targets, start=1):
        locality_id = target["id"]
        locality_name = target.get("canonicalName") or locality_id
        if number > 1:
            time.sleep(3.2)  # 18.75 req/min, below the documented 20 req/min limit.
        try:
            rows = []
            for position, place in enumerate(place_names(locality_id, locality_name)):
                if position:
                    time.sleep(3.2)
                rows += records_from_response(post_madd(place), locality_id, locality_name, retrieved_at)
            for row in rows:
                ident = row["identity"]
                key = (locality_id, ident.get("EGID"), ident.get("EGAID"), ident.get("EWID"))
                all_records[key] = row
            locality_stats.append({"localityId": locality_id, "localityName": locality_name,
                                   "records": len(rows), "status": "ok" if rows else "no_matching_public_records"})
            print(f"[{number}/{len(targets)}] {locality_name}: {len(rows)} public dwelling/address records", flush=True)
        except Exception as exc:
            errors.append({"localityId": locality_id, "localityName": locality_name, "error": str(exc)[:600]})
            locality_stats.append({"localityId": locality_id, "localityName": locality_name, "records": 0, "status": "error"})
            print(f"[{number}/{len(targets)}] ERROR {locality_name}: {exc}", file=sys.stderr, flush=True)

    ordered = sorted(all_records.values(), key=lambda r: (
        r["localityId"], str(r["identity"].get("EGID") or ""),
        str(r["identity"].get("EGAID") or ""), str(r["identity"].get("EWID") or "")))
    tmp = OUT_JSONL_GZ.with_suffix(".jsonl.gz.tmp")
    with tmp.open("wb") as raw:
        with gzip.GzipFile(fileobj=raw, mode="wb", mtime=0, filename="") as compressed:
            for row in ordered:
                compressed.write((json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8"))
    tmp.replace(OUT_JSONL_GZ)
    digest = hashlib.sha256(OUT_JSONL_GZ.read_bytes()).hexdigest()
    compressed_bytes = OUT_JSONL_GZ.stat().st_size
    manifest = {
        "schemaVersion": 1,
        "datasetId": "immogr-public-gwr-locality-enrichment",
        "generatedAt": retrieved_at,
        "scope": "Only the 45 localities listed in data/immogr/archive/locality-index.json; exact locality-name queries.",
        "source": {
            "publisher": "Swiss Federal Statistical Office (BFS)",
            "title": "Federal Register of Buildings and Dwellings (GWR), public access level A",
            "landingPage": SOURCE_PAGE,
            "api": SOURCE_DATA,
            "licenseNote": "Only public access level A records are requested. BFS requires attribution (author, dataset title, and dataset link).",
            "privacyNote": "No owner, occupant, private contact, or access-restricted level-B data is requested or stored."
        },
        "matching": {
            "method": "MADD advanced query with exact placeName",
            "identifiers": ["EGID", "EGAID", "EWID", "EGRID"],
            "warning": "A locality with no returned records is not evidence that no buildings or properties exist. Verify spelling, administrative boundaries, and MADD query coverage."
        },
        "recordCount": len(ordered),
        "compression": "gzip",
        "compressedBytes": compressed_bytes,
        "sha256": digest,
        "file": OUT_JSONL_GZ.name,
        "localities": locality_stats,
        "errors": errors,
    }
    properties = [json.loads(line) for line in REGISTRY.read_text(encoding="utf-8").splitlines() if line.strip()]
    manifest["propertyReview"] = write_property_review(properties, ordered, retrieved_at)
    OUT_MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"TOTAL public records: {len(ordered)}; compressed bytes: {compressed_bytes}; errors: {len(errors)}; sha256: {digest}")
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as summary:
            summary.write("## ImmoGR public GWR enrichment\n\n")
            summary.write(f"- Records: **{len(ordered)}**\n- Localities: **{len(targets)}**\n- Errors: **{len(errors)}**\n- SHA-256: `{digest}`\n\n")
            summary.write("| Locality | Records | Status |\n|---|---:|---|\n")
            for item in locality_stats:
                summary.write(f"| {item['localityName']} | {item['records']} | {item['status']} |\n")
            if errors:
                summary.write("\n### Errors\n")
                for item in errors:
                    summary.write(f"- {item['localityName']}: {item['error']}\n")
    # Fail only if no usable official data was obtained at all. Partial localities
    # are retained and reported rather than discarded.
    return 1 if not ordered else 0


if __name__ == "__main__":
    raise SystemExit(main())
