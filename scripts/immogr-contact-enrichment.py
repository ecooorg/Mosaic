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

# Public business contacts verified against each organisation's own contact/imprint page.
# They are recorded only as intermediary/agency contacts when that organisation is named
# in the property's own archived listing evidence; never as the property's owner.
AGENCIES = {
    "Conrad + Magnin AG": {"phone":"+41 81 533 05 05","email":"info@cmimmo.ch","url":"https://cmimmo.ch/impressum/"},
    "ADDISSA AG": {"phone":"+41 81 925 33 55","email":"info@addissa.ch","url":"https://addissa.ch/"},
    "Wincasa AG": {"phone":"+41 58 455 77 77","email":"info@wincasa.ch","url":"https://wincasa.ch/de-ch/uber-wincasa/kontaktinformationen-de"},
    "Montana AG Liegenschaften": {"phone":"+41 81 255 16 77","email":"info@montana.ag","url":"https://www.montana.ag/kontakt/"},
    "Privera AG": {"phone":"+41 81 258 30 80","email":"chur@privera.ch","url":"https://www.privera.ch/oeffnungszeiten"},
    "Berger Immobilien Treuhand AG": {"phone":"+41 81 257 00 00","email":"info@bergerimmo.ch","url":"https://www.bergerimmo.ch/pages/kontakt/"},
    "DEFLORIN AG": {"phone":"+41 81 377 70 12","email":"info@deflorin-ag.ch","url":"https://deflorin-ag.ch/ueber-uns/"},
    "H.I.T. Untervaz GmbH": {"phone":"+41 79 953 51 75","email":"info@hit-untervaz.ch","url":"https://www.hitverwaltung.ch/kontakt/"},
    "Th. Coray AG": {"phone":"+41 81 925 22 22","email":"info@thcoray.ch","url":"https://www.thcoray.ch/kontakt.html"},
    "Pensionskasse Graubünden": {"phone":"+41 81 257 35 75","email":"immo@pkgr.ch","url":"https://www.pkgr.ch/kontakt/"},
    "Livit AG": {"phone":"+41 58 360 33 33","email":"info@livit.ch","url":"https://www.livit.ch/de/information/kontakt"},
    "Vontobel Rageth Immobilien": {"phone":"+41 81 633 40 00","email":"info@vr-immobilien.ch","url":"https://de.cdn-website.com/41ae60cac40e4f658a0ab50cb480a171/files/uploaded/Expos_NeubauMFHGinellasBonaduz_202303_16.pdf"},
    "UMS AG": {"phone":"+41 31 381 00 01","email":"service@ums.ch","url":"https://www.ums.ch/ueber-uns/kontakt/"},
    "City Tower GmbH": {"phone":"+41 43 234 91 61","email":"info@c-tower.ch","url":"https://c-tower.ch/contact/"},
    "BHP Immobilien AG": {"phone":"+41 81 552 80 80","email":"info@bhp-immo.ch","url":"https://bhp-immo.ch/kontakt/"},
    "Nocasa Partner AG": {"phone":"+41 81 252 90 62","email":"info@nocasa.ch","url":"https://www.nocasa.ch/kontakt"},
    "Hagenbuch Immobilien & Treuhand GmbH": {"phone":"+41 81 286 67 67","email":"info@hagenbuch-immobilien.ch","url":"https://hagenbuch-immobilien-treuhand.digitalone.site/"},
    "Properti AG": {"phone":"+41 44 244 32 00","email":"info@properti.com","url":"https://properti.com/ch/de/unternehmen/kontakt"},
    "RE/MAX Immobilien in Zizers": {"phone":"+41 81 300 07 54","email":"zizers@remax.ch","url":"https://www.remax.ch/de/immobilienbueros"},
    "Blaues Kreuz Chur Graubünden": {"phone":"+41 81 252 43 41","email":"info@blaueskreuz-gr.ch","url":"https://gr.blaueskreuz.ch/kontakt"},
    "Auwiesen Immobilien AG": {"phone":"+41 52 260 33 00","email":"info@auwiesen.ch","url":"https://www.auwiesen.ch/Impressum"},
    "Nobilis-Estate AG": {"phone":"+41 81 632 30 20","email":"desk@nobilis-estate.com","url":"https://nobilis-estate.com/de/ueber-uns/kontakt"},
    "RIVAG Immobilien AG": {"phone":"+41 71 595 11 00","email":"vermietung@rivag.ch","url":"https://www.rivag.ch/kontakt"},
    "Thöny-Treuhand": {"phone":"+41 81 330 64 91","email":"thoeny.treuhand@bluewin.ch","url":"https://www.local.ch/de/d/malans-gr/7208/thoeny-treuhand-9MXSU_-IFXQCsRBOj31wNA"},
    "Blaesi Immobilien AG": {"phone":None,"email":None,"url":None},
    "6193 Immo AG": {"phone":None,"email":None,"url":None},
    "Treuhand Center AG": {"phone":None,"email":None,"url":None},
    "BRIC Immobilien AG": {"phone":None,"email":None,"url":None},
    "RE/MAX Immobilien": {"phone":None,"email":None,"url":None},
    "Nocasa Partner AG": {"phone":"+41 81 252 90 62","email":"info@nocasa.ch","url":"https://www.nocasa.ch/kontakt"},
}

PROPERTY_CONTACTS = {
    "Haus Montana 1/9": {"address":"Fadail 3, 7078 Lenzerheide","phone":"+41 77 466 93 60","email":"haus-montana@bluewin.ch","url":"https://www.graubuenden.ch/de/beherbergung/haus-montana-19","confidence":"high","note":"Öffentliche Objektkontaktangaben im Tourismus-Eintrag; Objektadresse/Verwaltungsadresse bitte vor Ort bestätigen."},
    "Tgesa La Roiva 30": {"address":"Voa Davos Lai 15, 7078 Lenzerheide","phone":"+41 81 385 01 01","email":"info@tgesalaroiva.ch","url":"https://www.graubuenden.ch/de/beherbergung/tgesa-la-roiva-30","confidence":"high","note":"Öffentlicher Kontakt und Adresse im objektbezogenen Tourismus-Eintrag."},
    "Casa Admisa": {"address":"Via Cangina 8B, 7017 Flims","phone":"+41 79 337 07 23","email":"casa.admisa@gmail.com","url":"https://www.allbiz.ch/casa-admisa-ferienwohnung-079-337-07-23","confidence":"medium","note":"Öffentlicher Verzeichniseintrag für Casa Admisa; Kontaktdaten und Objektzuordnung bestätigen."},
    "Hapimag Resort Flims": {"address":"Via Gutveina 8A, 7018 Flims Waldhaus","phone":"+41 81 928 11 11","email":"flims@hapimag.com","url":"https://www.local.ch/en/d/flims-waldhaus/7018/hapimag-resort-flims-BbLd3pUzeFxq-3XyRlaVQw","confidence":"high","note":"Öffentlicher Resort-Kontakt; Zuordnung zu einer einzelnen Wohnung im Resort bestätigen."},
    "Haus Montana 1/1": {"address":"Fadail 1, 7078 Lenzerheide","phone":None,"email":"haus-montana@bluewin.ch","url":"https://www.graubuenden.ch/en/lodging/haus-montana-11-0","confidence":"high","note":"Objektbezogener Tourismus-Eintrag; E-Mail ist Kontakt des Objekts."},
    "Haus Montana 3/7": {"address":"Fadail 3, 7078 Lenzerheide","phone":None,"email":"haus-montana@bluewin.ch","url":"https://chalet.myswitzerland.com/location-vacances/lenzerheide/haus-montana-37-a128c16d541242e88a2909ec7c49edb9/","confidence":"high","note":"Objektbezogener Tourismus-Eintrag; E-Mail ist Kontakt des Objekts."},
    "Tgesa La Roiva 27": {"address":"Voa Davos Lai 15, 7078 Lenzerheide","phone":"+41 81 385 01 01","email":"info@tgesalaroiva.ch","url":"https://www.graubuenden.ch/en/lodging/tgesa-la-roiva-27","confidence":"high","note":"Objektbezogener Tourismus-Eintrag mit Adresse und direktem Unterkunftskontakt."},
    "Soleval Tavanera 174 Hongler": {"address":"Ferienzentrum Soleval, 7078 Lenzerheide","phone":"+41 79 473 91 49","email":"soleval174@gmail.com","url":"https://www.graubuenden.ch/de/beherbergung/soleval-tavanera-174-hongler","confidence":"high","note":"Objektbezogener Tourismus-Eintrag; Gebäude-/Ferienzentrumadresse, Wohnungszuordnung bestätigen."},
    "A301": {"address":"Seestrasse 1, 7078 Lenzerheide","phone":"+41 81 356 29 92","email":"ferien@bosshard-fewo.ch","url":"https://www.bestzeitferienwohnungen.ch/unterkuenfte/59/a302","confidence":"high","note":"Официальный сайт Bestzeit указывает A301 и A302 в одном доме; адрес Seestrasse 1 подтверждён для A302 и применён к A301 как соседней квартире того же здания."},
    "A302": {"address":"Seestrasse 1, 7078 Lenzerheide","phone":"+41 81 356 29 92","email":"ferien@bosshard-fewo.ch","url":"https://www.bestzeitferienwohnungen.ch/unterkuenfte/59/a302","confidence":"high","note":"Официальная карточка Bestzeit с адресом объекта и контактами управляющего."},
    "Casa Jettli": {"address":"Via Davos 14, 7017 Flims Dorf","phone":"+41 81 927 77 11","email":"reservation@flimslaax.com","url":"https://chalet.myswitzerland.com/ferienwohnung/flims/casa-jettli-37f1b330e16e442baf1d2c0b7e0c21b2/","confidence":"high","note":"Objektbezogener Tourismus-Eintrag; Kontakt der Buchungsstelle, nicht zwingend Eigentümer."},
    "Casa Ariana": {"address":"Via las Pleuncas 7, 7017 Flims Dorf","phone":"+41 81 927 77 11","email":"reservation@flimslaax.com","url":"https://chalet.myswitzerland.com/holiday-rentals/flims/casa-ariana-03682272918b45218ad4a2ac163dccc3/","confidence":"high","note":"Objektbezogener Tourismus-Eintrag; Kontakt der Buchungsstelle, nicht zwingend Eigentümer."},
    "Arcula": {"address":"Via La Quadra 6, 7017 Flims Dorf","phone":"+41 81 927 77 11","email":"reservation@flimslaax.com","url":"https://chalet.myswitzerland.com/holiday-rentals/flims/arcula-57cbc085d93c477fb6bcad28cad60592/","confidence":"high","note":"Objektbezogener Tourismus-Eintrag; Kontakt der Buchungsstelle, nicht zwingend Eigentümer."},
    "Mandola": {"address":"Via Nova 16, 7017 Flims Dorf","phone":"+41 81 927 77 11","email":"reservation@flimslaax.com","url":"https://chalet.myswitzerland.com/holiday-rentals/flims/mandola-695463c5bca44561890eb6f47f0a19d8/","confidence":"high","note":"Objektbezogener Tourismus-Eintrag; Kontakt der Buchungsstelle, nicht zwingend Eigentümer."},
    "Holzerheim": {"address":"Via Conn 573, 7017 Flims Dorf","phone":"+41 79 433 67 49","email":"casty@conn.ch","url":"https://www.holzerheim.ch/","confidence":"high","note":"Официальный сайт объекта; прямой контакт хозяина/бронирования."},
    "Casa Daida": {"address":"Via Prau Curtgin 1, 7017 Flims Dorf","phone":None,"email":None,"url":"https://www.graubuenden.ch/de/beherbergung/casa-daida","confidence":"high","note":"Адрес указан в официальном туристическом каталоге; телефон и email на странице не опубликованы."},
    "Peaks Place": {"address":"Via Uletsch 1, 7031 Laax","phone":"+41 81 927 14 14","email":"reception@peaks-place.com","url":"https://www.peaks-place.com/kontakt/","confidence":"high","note":"Официальный контакт отеля/апарт-отеля; для отдельных апартаментов проверить, относится ли запрос к ресепшену."},
    "BlackSummit Wohnungen": {"address":"Via Cons 2-6, 7031 Laax","phone":"+41 81 927 77 11","email":"reservation@flimslaax.com","url":"https://chalet.myswitzerland.com/mieszkania/laax/blacksummit-wohnungen-0750910f2d5c4d2892abf74c63d1edbc/","confidence":"high","note":"Объектовый туристический листинг; контакт бронирования Flims Laax."},
    "Alp Resort Ski In/Ski Out": {"address":"Cuolm Liung 30, 7032 Laax Murschetg","phone":None,"email":None,"url":"https://www.graubuenden.ch/en/lodging/alp-resort-ski-inski-out","confidence":"high","note":"Адрес указан в официальном туристическом каталоге; публичный email/телефон на карточке не указан."},
    "Signinablick": {"address":"Via Val 10a, 7031 Laax Dorf","phone":None,"email":None,"url":"https://www.graubuenden.ch/en/lodging/signinablick","confidence":"high","note":"Адрес указан в официальном туристическом каталоге; публичный email/телефон на карточке не указан."},
    "Baumann Laax Riva": {"address":"Via Principala 67, 7031 Laax GR","phone":"+41 81 927 77 11","email":"reservation@flimslaax.com","url":"https://chalet.myswitzerland.com/apartamento/laax/baumann-laax-riva-26a84a92df154bf1a8213dd0bcae8a09/","confidence":"high","note":"Объектовый туристический листинг; контакт бронирования Flims Laax."},
    "Casa Ual / Capaul": {"address":"Via Fraissen 2a, 7031 Laax Dorf","phone":"+41 81 927 77 11","email":"reservation@flimslaax.com","url":"https://chalet.myswitzerland.com/ferienwohnung/laax/casa-ual-capaul-11582ab97fbc497bb967f2a35303ac42/","confidence":"high","note":"Объектовый туристический листинг; контакт бронирования Flims Laax."},
    "Curnera I/6": {"address":"Via Prada 15, 7032 Laax Murschetg","phone":"+41 81 927 77 11","email":"reservation@flimslaax.com","url":"https://chalet.myswitzerland.com/ferienwohnung/laax/curnera-i6-8f7fd6ecc98b465b99c50eefc2fae80d/","confidence":"high","note":"Объектовый туристический листинг; контакт бронирования Flims Laax."},
    "Casa Zappaterra": {"address":"Via Maghers 13, 7032 Laax Murschetg","phone":"+41 81 927 77 11","email":"reservation@flimslaax.com","url":"https://chalet.myswitzerland.com/ferienwohnung/laax/casa-zappaterra-e3654b1f2a0d47a8b7359a812ca6eee6/","confidence":"high","note":"Объектовый туристический листинг; контакт бронирования Flims Laax."},
    "Casa Migiur": {"address":"Via Radiras 6, 7031 Laax Dorf","phone":"+41 81 927 77 11","email":"reservation@flimslaax.com","url":"https://chalet.myswitzerland.com/ferienwohnung/laax/casa-migiur-bd8c13fec17e4295be2669a36974e108/","confidence":"high","note":"Объектовый туристический листинг; контакт бронирования Flims Laax."}
}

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
