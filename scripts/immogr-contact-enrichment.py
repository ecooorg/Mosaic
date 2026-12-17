#!/usr/bin/env python3
"""Third-pass ImmoGR contact enrichment v1.7 from property-specific evidence and verified agency contacts."""
from __future__ import annotations
import json, os, re, unicodedata
from pathlib import Path
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parents[1]
ARCHIVE = ROOT / "data/immogr/archive"
INDEX = json.loads((ARCHIVE / "locality-index.json").read_text(encoding="utf-8"))
NOW = datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")

# Contact seeds are private data (Mosaic-data), hydrated into data/ before this script runs.
SEEDS_PATH = ROOT / "data/immogr/private-inputs/contact-seeds.json"
SEEDS = json.loads(SEEDS_PATH.read_text(encoding="utf-8"))

# Public business contacts verified against each organisation's own contact/imprint page.
# They are recorded only as intermediary/agency contacts when that organisation is named
# in the property's own archived listing evidence; never as the property's owner.
AGENCIES = SEEDS.get("AGENCIES", {})

PROPERTY_CONTACTS = SEEDS.get("PROPERTY_CONTACTS", {})

def jsonl(path):
    if not path.exists(): return []
    rows=[]
    for line in path.read_text(encoding="utf-8").splitlines():
        try:
            if line.strip(): rows.append(json.loads(line))
        except Exception: pass
    return rows

def norm(s):
    s=unicodedata.normalize("NFKD",str(s or "").casefold())
    return "".join(c for c in s if not unicodedata.combining(c))

def add_flag(card):
    card.setdefault("reviewFlags",[])
    if "требует подтверждение" not in card["reviewFlags"]:
        card["reviewFlags"].append("требует подтверждение")

def mark(card, key, source, confidence, note):
    card.setdefault("fieldEvidence",{})[key]={
        "source":source,"confidence":confidence,"reviewStatus":"requires_confirmation","note":note
    }
    add_flag(card)

PHONE_RE = re.compile(r"(?<!\w)(?:\+41\s*(?:\(0\)\s*)?\d{2}\s*\d{3}\s*\d{2}\s*\d{2}|0\d{2}\s*\d{3}\s*\d{2}\s*\d{2}|\+49\s*\d{2,4}[\s/-][\d\s/-]{5,}|\+423\s*\d{3}\s*\d{2}\s*\d{2})(?!\w)")
EMAIL_RE = re.compile(r"(?<![\w.+-])[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}(?![\w.-])", re.I)

def source_contexts(card, locality, documents_by_id):
    anchors=[]
    for value in [card.get("displayName"), card.get("address"), *(card.get("aliases") or [])]:
        if value and len(str(value).strip())>=4: anchors.append(str(value).strip())
    contexts=[]
    seen=set()
    for ev in card.get("evidence") or []:
        quote=str(ev.get("quote") or "")
        entry=str(ev.get("entry") or "")
        for anchor in [entry,*anchors]:
            if not anchor: continue
            at=norm(quote).find(norm(anchor))
            if at>=0:
                snippet=quote[max(0,at-180):min(len(quote),at+len(anchor)+420)]
                key=(ev.get("documentId"),norm(snippet))
                if key not in seen:
                    contexts.append((snippet,ev,"property_quote")); seen.add(key)
                break
        for m in re.finditer(r"Current public listing:\s*([^|]+)",quote,re.I):
            segment=m.group(1)
            if any(norm(a) in norm(segment) for a in anchors if len(a)>4):
                contexts.append((segment,ev,"current_public_listing"))
        # Read the full archived document linked to this property's own evidence.
        # Contact extraction is bounded to the matching entry, not unrelated page footers.
        document=documents_by_id.get(str(ev.get("documentId") or ""))
        if document:
            full_text=str(document.get("extractedText") or document.get("text") or "")
            if not full_text and document.get("textPath"):
                try: full_text=(ROOT/str(document["textPath"])).read_text(encoding="utf-8")
                except (OSError,UnicodeError): full_text=""
            found=0
            for anchor in [entry,*anchors]:
                if len(anchor)<4: continue
                pos=0
                while found<6:
                    at=full_text.casefold().find(anchor.casefold(),pos)
                    if at<0: break
                    snippet=full_text[max(0,at-420):min(len(full_text),at+len(anchor)+650)]
                    key=(ev.get("documentId"),norm(snippet))
                    if key not in seen:
                        contexts.append((snippet,ev,"archived_document_property_context")); seen.add(key)
                    found+=1; pos=at+len(anchor)
                if found>=6: break
    return contexts


def classify_contact_context(text):
    if re.search(r"hausverwaltung|liegenschaftsverwaltung|property.?management|verwaltung|bewirtschaftung|facility.?management",text,re.I):
        role,directness="property_manager","intermediary_contact"
    elif re.search(r"immobilienagentur|immobilienmakler|agentur|agency|broker|vermittlung|makler",text,re.I):
        role,directness="agency","intermediary_contact"
    elif re.search(r"tourismusbüro|tourist.?office|guest.?information|verkehrsverein|tourismus.?information",text,re.I):
        role,directness="tourism_office","intermediary_contact"
    elif re.search(r"gastgeber|host|ferienwohnungsbesitzer",text,re.I):
        role,directness="host","direct_host_contact"
    elif re.search(r"eigentümer|eigentumer|(?:^|[^a-z])owner(?:$|[^a-z])|(?:^|[^a-z])landlord(?:$|[^a-z])|vermieter(?:in)?|verpächter",text,re.I):
        role,directness="owner_landlord","direct_owner_contact"
    else:
        role,directness="public_contact_role_unverified","public_contact_role_unverified"
    name=None
    pattern=r"(?:Ansprechpartner(?:in)?|Kontaktperson|Gastgeber(?:in)?|Vermieter(?:in)?|Eigentümer(?:in)?|Hausverwaltung|Liegenschaftsverwaltung|Verwaltung|Agentur|Immobilienagentur)\s*[:：-]\s*([A-ZÀ-Þ][\wÀ-ÿ&.'’ -]{2,75})"
    match=re.search(pattern,text,re.I)
    if match:
        candidate=re.split(r"\s{2,}|[|;•]|·",match.group(1))[0].strip(" ,.-")
        candidate=re.sub(r"\s+(?:Tel\.?|Telefon|Phone|E-?Mail|Email|www\.).*$","",candidate,flags=re.I).strip()
        if len(candidate)>=3 and re.search(r"[A-Za-zÀ-ÿ]",candidate) and not re.match(r"^(?:https?://|www\.)",candidate,re.I):
            name=candidate
    return {"role":role,"directness":directness,"name":name}

def clean_address_from_text(text, locality, postcodes):
    # Address must include a street/house number and the exact locality. Contact postal
    # addresses in other towns are intentionally not treated as property addresses.
    locs=[locality]
    if locality=="Domat/Ems": locs += ["Domat/Ems","Domat Ems"]
    for loc in locs:
        pattern=r"([A-ZÀ-ÿ0-9][A-ZÀ-ÿa-z0-9.'’/-]*(?:\s+[A-ZÀ-ÿa-z0-9.'’/-]+){0,5}\s+\d+[A-Za-z]?)\s*,?\s*(?:(\d{4})\s+)?"+re.escape(loc)+r"\b"
        m=re.search(pattern,text,re.I)
        if m:
            street=m.group(1).strip()
            pc=m.group(2) or (postcodes[0] if postcodes else "")
            return (street+", "+(pc+" " if pc else "")+locality).strip()
    return None

REPORT={"generatedAt":NOW,"cards":0,"cardsWithAddressAdded":0,"propertyPhonesAdded":0,"propertyEmailsAdded":0,
        "agencyPhonesAdded":0,"agencyEmailsAdded":0,"cardsWithAnyContactAdded":0,"errors":[],"agencyCompaniesApplied":{}}

for target in INDEX.get("targets",[]):
    lid=target["id"]; locality=target.get("canonicalName") or lid
    pfile=ARCHIVE/lid/"properties.jsonl"
    if not pfile.exists(): continue
    cards=jsonl(pfile); changed=False
    documents=jsonl(ARCHIVE/lid/"documents.jsonl")
    documents_by_id={str(doc.get("documentId") or ""):doc for doc in documents if doc.get("documentId")}
    postcodes=[str(x) for x in target.get("postcodes",[]) if str(x)]
    for card in cards:
        REPORT["cards"]+=1
        before_counts=(len(card.get("contacts") or []),bool(card.get("address")))
        contexts=source_contexts(card,locality,documents_by_id)
        evidence_sources=[]
        for _,ev,_ in contexts:
            evidence_sources.append({"url":ev.get("url"),"title":ev.get("title"),"documentId":ev.get("documentId")})
        evidence_sources=[x for x in evidence_sources if x.get("url")]
        # Fill missing or visibly malformed property addresses from an anchored source context.
        existing_address=str(card.get("address") or "")
        normalized_existing=clean_address_from_text(existing_address,locality,postcodes) if existing_address else None
        if not normalized_existing:
            candidate=None; candidate_ev=None
            for context,ev,kind in contexts:
                candidate=clean_address_from_text(context,locality,postcodes)
                if candidate:
                    candidate_ev=ev; break
            if not candidate:
                candidate=clean_address_from_text(str(card.get("displayName") or ""),locality,postcodes)
                candidate_ev=(card.get("evidence") or [{}])[0] if candidate else None
            if candidate:
                card["address"]=candidate
                mark(card,"address",{"url":candidate_ev.get("url") if candidate_ev else None,
                     "title":candidate_ev.get("title") if candidate_ev else None},"medium",
                     "Адрес с номером дома извлечён из контекста карточки; проверить точное соответствие отдельной квартире.")
                if existing_address:
                    REPORT["cardsAddressCorrected"]=REPORT.get("cardsAddressCorrected",0)+1
                else:
                    REPORT["cardsWithAddressAdded"]+=1
                changed=True
        contacts=card.setdefault("contacts",[])
        def add_contact(kind,value,role,directness,source,confidence="medium"):
            nonlocal_dummy=None
            if not value: return False
            key=(kind,value.casefold())
            if any((str(x.get("type","")).lower(),str(x.get("value","")).casefold())==key for x in contacts): return False
            contacts.append({"type":kind,"value":value,"role":role,"directness":directness,
                             "source":source,"confidence":confidence,"reviewStatus":"requires_confirmation"})
            mark(card,"contacts."+kind,source,confidence,"Публичный контакт найден в источнике; актуальность и связь с объектом требуют подтверждения.")
            return True
        for context,ev,kind in contexts:
            src={"url":ev.get("url"),"title":ev.get("title"),"documentId":ev.get("documentId")}
            attribution=classify_contact_context(context)
            contact_role=attribution["role"]
            contact_directness=attribution["directness"]
            if attribution.get("name"):
                roles=card.setdefault("roles",[])
                if not any(str(item.get("name") or "").casefold()==attribution["name"].casefold() and item.get("role")==contact_role for item in roles):
                    roles.append({"name":attribution["name"],"role":contact_role,"confidence":"medium",
                                  "sourceUrl":src.get("url"),
                                  "note":"Named contact/organisation extracted from property-anchored archived source context; role is not proof of legal ownership."})
                    changed=True
            phones=list(dict.fromkeys(re.sub(r"\s+"," ",m.group(0)).strip() for m in PHONE_RE.finditer(context)))
            emails=list(dict.fromkeys(m.group(0).lower() for m in EMAIL_RE.finditer(context)))
            for value in phones:
                if add_contact("phone",value,contact_role,contact_directness,src,"medium"):
                    REPORT["propertyPhonesAdded"]+=1; changed=True
            for value in emails:
                if add_contact("email",value,contact_role,contact_directness,src,"medium"):
                    REPORT["propertyEmailsAdded"]+=1; changed=True
        # Agency contact details are attached only when the exact agency name is stated in
        # the source quote for this property. They remain explicitly intermediary contacts.
        all_quote=" ".join(str(e.get("quote") or "")+" "+str(e.get("entry") or "") for e in card.get("evidence") or [])
        for company,details in AGENCIES.items():
            if company.casefold() not in all_quote.casefold(): continue
            if not details.get("url"): continue
            src={"url":details["url"],"title":company+" — official contact page"}
            role="Публичный контакт агентства/управляющей компании, указанной в объявлении; не подтверждает собственность или статус арендодателя."
            added=False
            if add_contact("phone",details.get("phone"),role,"listing_agency",src,"high"):
                REPORT["agencyPhonesAdded"]+=1; changed=True; added=True
            if add_contact("email",details.get("email"),role,"listing_agency",src,"high"):
                REPORT["agencyEmailsAdded"]+=1; changed=True; added=True
            if added:
                REPORT["agencyCompaniesApplied"][company]=REPORT["agencyCompaniesApplied"].get(company,0)+1
            card.setdefault("evidence",[])
            if not any(str(x.get("url") or "")==details["url"] for x in card["evidence"]):
                card["evidence"].append({"sourceId":"agency-contact-"+re.sub(r"[^a-z0-9]+","-",company.casefold()).strip("-"),
                    "documentId":None,"url":details["url"],"title":company+" — official public contact details",
                    "entry":company+" public contact","quote":"Official public contact details for the listing agency; intermediary only, not proof of property ownership.",
                    "publishedAt":None,"retrievedAt":NOW,"confidence":"high"})
                changed=True
            roles=card.setdefault("roles",[])
            if not any(str(x.get("name","")).casefold()==company.casefold() and x.get("role")=="agency" for x in roles):
                roles.append({"name":company,"role":"agency","confidence":"high","sourceUrl":details["url"],
                              "note":"Agency named in property listing; intermediary only, not owner/landlord."})
                changed=True
        # Exact named holiday-property contact records found in property-level tourism listings.
        for property_name,details in PROPERTY_CONTACTS.items():
            if norm(card.get("displayName")) != norm(property_name): continue
            src={"url":details["url"],"title":property_name+" — property-specific public listing"}
            if details.get("address") and str(card.get("address") or "") != details["address"]:
                had_address=bool(card.get("address"))
                card["address"]=details["address"]
                mark(card,"address",src,details["confidence"],details["note"])
                if had_address:
                    REPORT["cardsAddressCorrected"]=REPORT.get("cardsAddressCorrected",0)+1
                else:
                    REPORT["cardsWithAddressAdded"]+=1
                changed=True
            role="Публичный контакт конкретного объекта/курортного размещения; текущий статус и полномочия требуют подтверждения."
            if add_contact("phone",details.get("phone"),role,"property_specific_public_listing",src,details["confidence"]):
                REPORT["propertyPhonesAdded"]+=1; changed=True
            if add_contact("email",details.get("email"),role,"property_specific_public_listing",src,details["confidence"]):
                REPORT["propertyEmailsAdded"]+=1; changed=True
            card.setdefault("evidence",[])
            if not any(str(x.get("url") or "")==details["url"] for x in card["evidence"]):
                card["evidence"].append({"sourceId":"property-contact-"+re.sub(r"[^a-z0-9]+","-",property_name.casefold()).strip("-"),
                    "documentId":None,"url":details["url"],"title":property_name+" — public contact details",
                    "entry":property_name,"quote":details["note"],"publishedAt":None,"retrievedAt":NOW,
                    "confidence":details["confidence"]})
                changed=True
        if len(contacts)>before_counts[0] or bool(card.get("address"))!=before_counts[1]:
            REPORT["cardsWithAnyContactAdded"]+=1; changed=True
    if changed:
        pfile.write_text("".join(json.dumps(c,ensure_ascii=False,separators=(",",":"))+"\n" for c in cards),encoding="utf-8")

# Recompute cumulative completeness across the full 401-card set.
coverage={"cardsWithAddress":0,"cardsMissingAddress":0,"cardsWithPhone":0,"cardsMissingPhone":0,
          "cardsWithEmail":0,"cardsMissingEmail":0,"cardsWithAnyContact":0,"agencyContactRecords":0,
          "propertySpecificContactRecords":0,"cardsWithPropertySpecificContact":0,"cardsWithAgencyContact":0}
for target in INDEX.get("targets",[]):
    for card in jsonl(ARCHIVE/target["id"]/"properties.jsonl"):
        coverage["cardsWithAddress"] += int(bool(card.get("address")))
        coverage["cardsMissingAddress"] += int(not bool(card.get("address")))
        contacts=card.get("contacts") or []
        phones=[x for x in contacts if str(x.get("type","")).lower() in ("phone","telephone","mobile")]
        emails=[x for x in contacts if str(x.get("type","")).lower()=="email"]
        coverage["cardsWithPhone"] += int(bool(phones))
        coverage["cardsMissingPhone"] += int(not bool(phones))
        coverage["cardsWithEmail"] += int(bool(emails))
        coverage["cardsMissingEmail"] += int(not bool(emails))
        coverage["cardsWithAnyContact"] += int(bool(phones or emails))
        coverage["agencyContactRecords"] += sum(1 for x in contacts if x.get("directness")=="listing_agency")
        coverage["propertySpecificContactRecords"] += sum(1 for x in contacts if x.get("directness")!="listing_agency")
        coverage["cardsWithAgencyContact"] += int(any(x.get("directness")=="listing_agency" for x in contacts))
        coverage["cardsWithPropertySpecificContact"] += int(any(x.get("directness")!="listing_agency" for x in contacts))
REPORT.update(coverage)
report_path=ARCHIVE/"contact-enrichment-report.json"
report_path.write_text(json.dumps(REPORT,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
print(json.dumps(
    {key: value for key, value in REPORT.items()
     if isinstance(value, (int, float, bool)) or (key in ("status", "generatedAt") and isinstance(value, str))}
    if os.environ.get("GITHUB_ACTIONS") == "true" else REPORT,
    ensure_ascii=False
))
