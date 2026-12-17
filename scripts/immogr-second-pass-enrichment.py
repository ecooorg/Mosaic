#!/usr/bin/env python3
"""Second-pass ImmoGR enrichment. Adds explicit evidence-derived suggestions and review flags."""
from __future__ import annotations
import csv, json, os, re, unicodedata
from pathlib import Path
from difflib import SequenceMatcher
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parents[1]
ARCHIVE = ROOT / "data/immogr/archive"
INDEX = json.loads((ARCHIVE / "locality-index.json").read_text(encoding="utf-8"))
NOW = datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
CODE_LABELS = {}
code_file = ARCHIVE/"manual_uploads"/"other"/"kodes_codes_codici.csv"
if code_file.exists():
    with code_file.open("r",encoding="utf-8-sig",newline="") as handle:
        for row in csv.DictReader(handle,delimiter="\t"):
            key=(str(row.get("CMERKM") or ""),str(row.get("CECODID") or ""))
            label=str(row.get("CODTXTLD") or "").strip()
            if all(key) and label: CODE_LABELS[key]=label

REPORT = {"pass": 2, "generatedAt": NOW, "engine": "second-pass-2.7", "localities": 0, "cards": 0, "cardsChanged": 0,
          "addressSuggestions": 0, "roomsFilled": 0, "areaFilled": 0,
          "rentSuggestions": 0, "gwrExact": 0, "gwrReviewMatches": 0,
          "cardsStillSparse": 0, "fieldSuggestions": 0, "errors": []}

def norm(value):
    s = unicodedata.normalize("NFKD", str(value or "").casefold())
    s = "".join(c for c in s if not unicodedata.combining(c))
    s = s.replace("strasse", "str").replace("straße", "str").replace("str.", "str")
    return re.sub(r"[^a-z0-9]+", "", s)

def phrase(value):
    s = unicodedata.normalize("NFKD", str(value or "").casefold())
    s = "".join(c for c in s if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", " ", s).strip()

def jsonl(path):
    if not path.exists(): return []
    rows=[]
    for line in path.read_text(encoding="utf-8").splitlines():
        try:
            if line.strip(): rows.append(json.loads(line))
        except Exception: pass
    return rows

def evidence_text(card):
    parts=[]
    for ev in card.get("evidence") or []:
        parts.extend([str(ev.get("entry") or ""), str(ev.get("quote") or ""), str(ev.get("title") or "")])
    return " | ".join(x for x in parts if x)

def set_suggestion(card, field, value, source, confidence="medium", note=None):
    if value in (None, "", [], {}): return False
    if card.get(field) not in (None, "", [], {}): return False
    card[field] = value
    card.setdefault("fieldEvidence", {})[field] = {
        "source": source, "confidence": confidence,
        "reviewStatus": "requires_confirmation",
        "note": note or "Извлечено из сохранённого внешнего источника; требуется подтверждение."
    }
    card.setdefault("reviewFlags", [])
    if "требует подтверждение" not in card["reviewFlags"]:
        card["reviewFlags"].append("требует подтверждение")
    REPORT["fieldSuggestions"] += 1
    return True

def extract_from_quotes(card):
    text=evidence_text(card)
    if not text: return
    source = [{"sourceId": e.get("sourceId"), "documentId": e.get("documentId"),
               "url": e.get("url"), "title": e.get("title")}
              for e in card.get("evidence") or []]
    source=[x for x in source if x.get("sourceId") or x.get("url")]
    # Room counts are only taken from explicit Zimmer/room/chambre statements.
    if card.get("rooms") in (None, ""):
        m=re.search(r"(?<![\d])([1-9](?:[.,][05])?)\s*(?:Zimmer|Zimmerwohnung|rooms?|chambres?)\b", text, re.I)
        if m:
            value=float(m.group(1).replace(",", "."))
            if set_suggestion(card,"rooms",value,source,"medium","Explizite Zimmerzahl in gespeicherter Quellenpassage; Zuordnung zur einzelnen Einheit prüfen."):
                REPORT["roomsFilled"] += 1
    if card.get("areaSqm") in (None, ""):
        m=re.search(r"(?<![\d])([1-9]\d{1,3})\s*(?:m²|m2|qm|Quadratmeter)\b", text, re.I)
        if m:
            value=int(m.group(1))
            if 10 <= value <= 1000 and set_suggestion(card,"areaSqm",value,source,"medium","Площадь явно указана в сохранённой публикации; проверить, что относится к этой квартире."):
                REPORT["areaFilled"] += 1
    # Price is stored separately, never confused with CHF/m²/year or weekly rates.
    if not card.get("askingRentCHF"):
        m=re.search(r"(?:CHF|Fr\.?\s*)\s*([1-9]\d{2,4})(?![\d])", text, re.I)
        context=text[max(0,m.start()-35):m.end()+35] if m else ""
        if m and not re.search(r"/\s*(?:m²|m2|qm)|pro\s*m|m²\s*/\s*jahr|m2\s*/\s*jahr|woche|week|semaine", context, re.I):
            value=int(m.group(1))
            if 200 <= value <= 20000 and set_suggestion(card,"askingRentCHF",value,source,"low","В источнике найдено значение CHF; период оплаты может быть неясен, обязательно проверить."):
                card["askingRentPeriod"]="unknown"
                REPORT["rentSuggestions"] += 1
    # Address from saved evidence only when postcode and locality occur together.
    if not card.get("address"):
        for target in INDEX.get("targets",[]):
            locality=target.get("canonicalName") or target["id"]
            postcodes={str(x) for x in target.get("postcodes",[])}
            pattern=r"([\\wÀ-ÿ'’.-]+(?:\\s+[\\wÀ-ÿ'’.-]+){0,3})\\s+(\\d+[a-zA-Z]?)\\s*,?\\s*(\\d{4})\\s+"+re.escape(locality)+r"\\b"
            for m in re.finditer(pattern,text,re.I):
                pc=m.group(3)
                if postcodes and pc not in postcodes: continue
                suggestion=f"{m.group(1).strip()} {m.group(2)}, {pc} {locality}"
                if set_suggestion(card,"address",suggestion,source,"medium","Адрес извлечён из цитаты сохранённого источника; сверить номер дома и связь с объектом."):
                    REPORT["addressSuggestions"] += 1
                return

def gwr_candidates(records, address, locality_id):
    if not address: return [], "none"
    atext=phrase(address)
    # House number is mandatory for any building-register association.
    nums=re.findall(r"(?<!\w)(\d+[a-z]?)(?!\w)", atext)
    if not nums: return [], "none"
    house=nums[0]
    pc_match=re.search(r"(?<!\d)(\d{4})(?!\d)",str(address))
    postcode=pc_match.group(1) if pc_match else None
    street_part=atext
    for x in (house, postcode or "", phrase(locality_id)):
        if x: street_part=street_part.replace(x," ")
    street_part=norm(street_part)
    scored=[]
    for rec in records:
        a=rec.get("address") or {}
        if rec.get("localityId") != locality_id: continue
        if norm(a.get("houseNumber")) != norm(house): continue
        if postcode and norm(a.get("postcode")) != norm(postcode): continue
        source_street=norm(a.get("street"))
        if not source_street: continue
        score=SequenceMatcher(None,street_part,source_street).ratio() if street_part else 0
        if street_part == source_street: score=1.0
        if score >= 0.78: scored.append((score,rec))
    scored.sort(key=lambda x:x[0],reverse=True)
    if not scored: return [], "none"
    best=scored[0][0]
    top=[r for score,r in scored if score >= best-0.025]
    # Deduplicate dwellings by entrance before assessing uniqueness.
    entrances={}
    for rec in top:
        ident=rec.get("identity") or {}
        entrances.setdefault((ident.get("EGID"),ident.get("EGAID")),[]).append(rec)
    if len(entrances)==1:
        return next(iter(entrances.values())), ("exact" if best >= 0.999 else "review")
    return top, "ambiguous"

for target in INDEX.get("targets",[]):
    lid=target["id"]
    propfile=ARCHIVE/lid/"properties.jsonl"
    if not propfile.exists(): continue
    cards=jsonl(propfile)
    gwrfile=ARCHIVE/lid/"official-registers"/"manual-exports.jsonl"
    gwr=[r for r in jsonl(gwrfile) if r.get("recordType")=="official_gwr_public_register"]
    REPORT["localities"] += 1
    changed=0
    for card in cards:
        before=json.dumps(card,ensure_ascii=False,sort_keys=True)
        extract_from_quotes(card)
        # Keep the exact-match result, but mark dwelling-level ambiguity explicitly.
        if card.get("officialGwr"):
            card["officialGwr"].setdefault("reviewStatus",
                "requires_confirmation" if int(card["officialGwr"].get("dwellingCount") or 0)>1 else "official_building_match")
            if int(card["officialGwr"].get("dwellingCount") or 0)>1:
                card.setdefault("reviewFlags",[])
                if "требует подтверждение" not in card["reviewFlags"]: card["reviewFlags"].append("требует подтверждение")
            REPORT["gwrExact"] += 1
        candidates,method=gwr_candidates(gwr,card.get("address"),lid)
        if candidates and method in ("review","ambiguous") and not card.get("officialGwr"):
            rec=candidates[0]
            card["officialGwr"]={
                "identity":rec.get("identity") or {},
                "building":rec.get("building") or {},
                "dwelling":None,
                "dwellingCount":len({str((x.get("identity") or {}).get("EWID")) for x in candidates if (x.get("identity") or {}).get("EWID") is not None}),
                "source":rec.get("source") or {},
                "matchMethod":"street_house_postcode_similarity" if method=="review" else "ambiguous_address_candidates",
                "matchConfidence":"medium" if method=="review" else "low",
                "reviewStatus":"requires_confirmation",
                "reviewNote":"Предварительное совпадение по населённому пункту, номеру дома, индексу и сходству названия улицы; подтвердить вручную."
            }
            card.setdefault("reviewFlags",[])
            if "требует подтверждение" not in card["reviewFlags"]: card["reviewFlags"].append("требует подтверждение")
            REPORT["gwrReviewMatches"] += 1
        if card.get("officialGwr"):
            gwr_card=card["officialGwr"]
            # Entrance coordinates are building-level LV95 references, not unit-centre coordinates.
            if not card.get("mapReference"):
                ident=gwr_card.get("identity") or {}
                coordinate_rows=[x for x in gwr if (x.get("identity") or {}).get("EGID")==ident.get("EGID")
                                 and (x.get("identity") or {}).get("EGAID")==ident.get("EGAID")
                                 and (x.get("address") or {}).get("eastLV95") not in (None,"")
                                 and (x.get("address") or {}).get("northLV95") not in (None,"")]
                coordinate_pairs={(str((x.get("address") or {}).get("eastLV95")),str((x.get("address") or {}).get("northLV95"))) for x in coordinate_rows}
                if len(coordinate_pairs)==1:
                    east,north=next(iter(coordinate_pairs))
                    card["mapReference"]=f"LV95 entrance coordinates: {east}, {north}"
                    card.setdefault("fieldEvidence",{})["mapReference"]={
                        "source":coordinate_rows[0].get("source") or {},"confidence":"medium",
                        "reviewStatus":"requires_confirmation",
                        "note":"Координаты официального входа в здание (LV95), не координаты отдельной квартиры; проверить адресное совпадение."
                    }
                    card.setdefault("reviewFlags",[])
                    if "требует подтверждение" not in card["reviewFlags"]: card["reviewFlags"].append("требует подтверждение")
            b=gwr_card.get("building") or {}
            src=gwr_card.get("source") or {}
            # Translate official GWR code values using the supplied BFS multilingual code table.
            for field, code_field in [("buildingCategoryText","category"),("buildingClassText","class")]:
                raw=b.get(code_field)
                label=CODE_LABELS.get((("GKAT" if code_field=="category" else "GKLAS"),str(raw or "")))
                set_suggestion(card,field,label,src,"high","Официальная расшифровка кода GWR из приложенной таблицы кодов; относится к зданию.")
            for key,value in [("buildingYear",b.get("yearOfConstruction")),("buildingAreaSqm",b.get("areaM2")),("buildingFloors",b.get("floors"))]:
                set_suggestion(card,key,value,src,"medium","Характеристика здания из GWR; не считать характеристикой отдельной квартиры.")
            # Dwelling facts are transferred only when GWR provides one unambiguous dwelling.
            dw=gwr_card.get("dwelling") or {}
            if int(gwr_card.get("dwellingCount") or 0)==1:
                if card.get("rooms") in (None,""):
                    set_suggestion(card,"rooms",dw.get("rooms"),src,"medium","Единственная квартира в записи GWR для данного входа; подтвердить соответствие арендуемому объекту.")
                if card.get("areaSqm") in (None,""):
                    set_suggestion(card,"areaSqm",dw.get("areaM2"),src,"medium","Площадь единственной квартиры из GWR; подтвердить соответствие арендуемому объекту.")
                floor_code=dw.get("floor")
                floor_label=CODE_LABELS.get(("WSTWK",str(floor_code or "")))
                set_suggestion(card,"dwellingFloorText",floor_label,src,"medium","Этаж по коду GWR; подтвердить соответствие арендуемой квартире.")
                status_code=dw.get("status")
                status_label=CODE_LABELS.get(("WSTAT",str(status_code or "")))
                set_suggestion(card,"dwellingStatusText",status_label,src,"medium","Статус квартиры по реестру GWR; проверить актуальность.")
        if not card.get("address") and not card.get("rooms") and not card.get("areaSqm") and not card.get("roles") and not card.get("contacts"):
            REPORT["cardsStillSparse"] += 1
        after=json.dumps(card,ensure_ascii=False,sort_keys=True)
        if after != before: changed += 1
    REPORT["cards"] += len(cards)
    REPORT["cardsChanged"] += changed
    propfile.write_text("\n".join(json.dumps(x,ensure_ascii=False,separators=(",",":")) for x in cards)+"\n",encoding="utf-8")

# Recompute durable coverage from saved cards so idempotent reruns report cumulative state.
coverage = {
    "cardsWithReviewFlag": 0, "cardsWithFieldEvidence": 0, "fieldsMarkedForConfirmation": 0,
    "cardsWithGwr": 0, "cardsWithExactGwr": 0, "cardsWithApproximateGwr": 0,
    "cardsMissingAddress": 0, "cardsMissingRooms": 0, "cardsMissingArea": 0,
    "cardsMissingRoles": 0, "cardsMissingContacts": 0, "cardsStillSparse": 0
}
total_cards = total_localities = 0
for target in INDEX.get("targets", []):
    pfile = ARCHIVE/target["id"]/"properties.jsonl"
    if not pfile.exists(): continue
    total_localities += 1
    for card in jsonl(pfile):
        total_cards += 1
        flags = card.get("reviewFlags") or []
        fields = card.get("fieldEvidence") or {}
        gwr = card.get("officialGwr") or {}
        coverage["cardsWithReviewFlag"] += int("требует подтверждение" in flags)
        coverage["cardsWithFieldEvidence"] += int(bool(fields))
        coverage["fieldsMarkedForConfirmation"] += len(fields)
        coverage["cardsWithGwr"] += int(bool(gwr))
        method = str(gwr.get("matchMethod") or "")
        coverage["cardsWithExactGwr"] += int(method == "exact_unique_full_address")
        coverage["cardsWithApproximateGwr"] += int(bool(gwr) and method != "exact_unique_full_address")
        coverage["cardsMissingAddress"] += int(not card.get("address"))
        coverage["cardsMissingRooms"] += int(card.get("rooms") in (None, ""))
        coverage["cardsMissingArea"] += int(card.get("areaSqm") in (None, ""))
        coverage["cardsMissingRoles"] += int(not card.get("roles"))
        coverage["cardsMissingContacts"] += int(not card.get("contacts"))
        coverage["cardsStillSparse"] += int(not card.get("address") and card.get("rooms") in (None, "")
                                             and card.get("areaSqm") in (None, "")
                                             and not card.get("roles") and not card.get("contacts"))
REPORT.update(coverage)
REPORT["fieldSuggestions"] = coverage["fieldsMarkedForConfirmation"]
REPORT["cards"] = total_cards
REPORT["localities"] = total_localities
report_path=ARCHIVE/"second-pass-enrichment-report.json"
report_path.write_text(json.dumps(REPORT,ensure_ascii=False,indent=2)+"\\n",encoding="utf-8")
print(json.dumps(
    {key: value for key, value in REPORT.items()
     if isinstance(value, (int, float, bool)) or (key in ("status", "generatedAt") and isinstance(value, str))}
    if os.environ.get("GITHUB_ACTIONS") == "true" else REPORT,
    ensure_ascii=False
))
