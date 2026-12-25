#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const REGISTRY = 'data/immogr/registry/properties.jsonl';
const REGISTRY_MANIFEST = 'data/immogr/registry/manifest.json';
const CANDIDATE_MANIFEST = 'data/immogr/enrichment/review/valuation-research-candidate-manifest.json';
const SOURCE_URL = 'https://www.gwr.admin.ch/de/data/supply/public_content.html';
const fail = message => { throw new Error(message); };
const isEmpty = value => value === undefined || value === null || value === '' ||
  (typeof value === 'string' && /^(not recorded|not specified|unknown|n\/?a|—|-)$/i.test(value.trim())) ||
  (Array.isArray(value) && value.length === 0);
const numberValue = value => value === undefined || value === null || value === '' ? null : Number(String(value).replace(',', '.'));
const parseJsonl = (text, label) => text.split(/\r?\n/).filter(Boolean).map((line, index) => {
  try { return JSON.parse(line); }
  catch (error) { fail(label + ' has invalid JSON on line ' + (index + 1) + ': ' + error.message); }
});
const addFlag = (property, flag) => {
  property.reviewFlags = Array.isArray(property.reviewFlags) ? property.reviewFlags : [];
  if (!property.reviewFlags.includes(flag)) property.reviewFlags.push(flag);
};
const sourceEvidence = (property, item) => {
  property.evidence = Array.isArray(property.evidence) ? property.evidence : [];
  const key = JSON.stringify([item.sourceId, item.url, item.title, item.quote, item.feature]);
  if (property.evidence.some(existing => JSON.stringify([existing.sourceId, existing.url, existing.title, existing.quote, existing.feature]) === key)) return false;
  property.evidence.push(item);
  return true;
};
const fieldEvidence = (property, key, value) => {
  property.fieldEvidence = property.fieldEvidence && typeof property.fieldEvidence === 'object' && !Array.isArray(property.fieldEvidence)
    ? property.fieldEvidence : {};
  if (!property.fieldEvidence[key]) property.fieldEvidence[key] = value;
};
const floorLabel = code => {
  const n = Number(code);
  if (n === 3100) return 'EG / Hochparterre (GWR code 3100)';
  if (n >= 3101 && n <= 3199) return (n - 3100) + '. OG (GWR code ' + n + ')';
  if (n >= 3401 && n <= 3419) return (n - 3400) + '. UG (GWR code ' + n + ')';
  return 'GWR floor code ' + String(code);
};
const floorEquivalent = (current, code) => {
  const text = String(current || '').toLocaleLowerCase('de-CH');
  const n = Number(code);
  if (n === 3100) return /\beg\b|hochparterre|parterre|ground floor/i.test(text);
  if (n >= 3101 && n <= 3199) return text.includes((n - 3100) + '. og') || text.includes((n - 3100) + ' floor');
  if (n >= 3401 && n <= 3419) return text.includes((n - 3400) + '. ug') || text.includes('basement');
  return text.includes(String(code));
};

export function enrichCanonicalRegistry(properties, candidateRows, candidateManifest, options = {}) {
  const now = options.now || new Date().toISOString();
  const expectedCount = options.expectedCount ?? 563;
  if (!Array.isArray(properties) || !Array.isArray(candidateRows)) fail('Registry and candidate rows must be arrays.');
  if (properties.length !== expectedCount || candidateRows.length !== expectedCount || candidateManifest.recordCount !== expectedCount) fail('Expected ' + expectedCount + ' canonical and candidate cards.');
  const beforeIds = properties.map(row => row.propertyId);
  if (beforeIds.some(id => !id) || new Set(beforeIds).size !== beforeIds.length) fail('Canonical propertyId values are missing or duplicated.');
  if (new Set(candidateRows.map(row => row.propertyId)).size !== expectedCount) fail('Candidate propertyId values are missing or duplicated.');
  if (properties.some((row, index) => row.propertyId !== candidateRows[index].propertyId)) fail('Candidate propertyId order/set does not exactly match canonical registry.');
  const shape = Object.keys(properties[0] || {}).sort().join('|');
  if (properties.some(row => Object.keys(row).sort().join('|') !== shape)) fail('Canonical top-level property shape is inconsistent.');

  const stats = {
    cardsEnriched: properties.length,
    officialGwrBuildingMatchesAdded: 0,
    buildingYearFieldsAdded: 0,
    buildingFootprintFieldsAdded: 0,
    buildingFloorsFieldsAdded: 0,
    uniqueRoomsAreaSignalCards: 0,
    existingDwellingMatchesMarkedForReview: 0,
    dwellingFloorFieldsAdded: 0,
    dwellingStatusFieldsAdded: 0,
    provisionalGwrDwellingAttributions: 0,
    amenityLeadCards: 0,
    amenityLeadMentions: 0,
    gwrEvidenceRecordsAdded: 0,
    featureEvidenceRecordsAdded: 0,
    fieldConflictsAdded: 0,
    allOriginalPropertyIdsPreserved: true,
    topLevelPropertyFieldsUnchanged: Object.keys(properties[0] || {}).length
  };
  const featureLabels = {
    balcony: 'balcony', parking: 'parking', renovated: 'renovated',
    garden: 'garden', view: 'view', lift: 'lift', terrace: 'terrace',
    heating: 'heating', furnished: 'furnished', pool: 'pool'
  };

  for (let index = 0; index < properties.length; index++) {
    const property = properties[index];
    const candidate = candidateRows[index];
    const research = candidate.valuationResearch || {};
    property.fieldEvidence = property.fieldEvidence && typeof property.fieldEvidence === 'object' && !Array.isArray(property.fieldEvidence)
      ? property.fieldEvidence : {};
    property.reviewFlags = Array.isArray(property.reviewFlags) ? property.reviewFlags : [];

    property.fieldEvidence.valuationResearch = {
      ...research,
      integrationStatus: 'INTEGRATED_AS_REVIEW_METADATA',
      reviewStatus: 'requires_confirmation',
      sourceManifest: CANDIDATE_MANIFEST,
      sourceGeneratedAt: candidateManifest.generatedAt,
      sourceCommit: candidateManifest.sourceCommit,
      integrationVersion: 2
    };

    const candidateGwr = candidate.officialGwr;
    if (candidateGwr && isEmpty(property.officialGwr)) {
      property.officialGwr = candidateGwr;
      stats.officialGwrBuildingMatchesAdded++;
      addFlag(property, 'gwr_building_match_requires_confirmation');
      const source = candidateGwr.source || {};
      fieldEvidence(property, 'officialGwr', {
        source: { url: source.sourceUrl || SOURCE_URL, title: 'Swiss Federal Statistical Office — GWR public access level A' },
        confidence: 'high', reviewStatus: 'requires_confirmation',
        note: 'Exact building entrance/address match. This is a building-level fact, not an individual-apartment attribution.'
      });
      if (source.sourceUrl) {
        const quote = 'Exact building entrance/address match. EGID ' + String(candidateGwr.identity?.EGID || 'not recorded') +
          '; construction year ' + String(candidateGwr.building?.yearOfConstruction || 'not recorded') +
          '; building footprint ' + String(candidateGwr.building?.areaM2 || 'not recorded') +
          ' m²; floors ' + String(candidateGwr.building?.floors || 'not recorded') +
          '; dwelling candidates at entrance ' + String(candidateGwr.dwellingCount ?? 'unknown') +
          '. Building-level only; apartment attribution requires confirmation.';
        if (sourceEvidence(property, {
          sourceId: 'gwr-building-' + String(candidateGwr.identity?.EGID || property.propertyId),
          url: source.sourceUrl, title: 'Swiss Federal Statistical Office — GWR public access level A',
          quote, retrievedAt: source.retrievedAt || null, confidence: 'high',
          identityEligible: false, sourceType: 'official_gwr_building_metadata',
          reviewStatus: 'requires_confirmation'
        })) stats.gwrEvidenceRecordsAdded++;
      }
    }

    const valuationFields = research.valuationFields || {};
    const buildingFields = [
      ['buildingYear', 'buildingYear', 'buildingYearFieldsAdded', 'GWR construction year for the matched building; not a dwelling renovation year.'],
      ['buildingFootprintSqm', 'buildingAreaSqm', 'buildingFootprintFieldsAdded', 'GWR building footprint; not dwelling living area or parcel area.'],
      ['buildingFloors', 'buildingFloors', 'buildingFloorsFieldsAdded', 'GWR total building floors; not the apartment floor.']
    ];
    for (const [candidateKey, propertyKey, counter, note] of buildingFields) {
      const proposed = valuationFields[candidateKey]?.value;
      if (isEmpty(proposed)) continue;
      const source = candidateGwr?.source || {};
      const evidence = {
        source: { url: source.sourceUrl || SOURCE_URL, title: 'Swiss Federal Statistical Office — GWR public access level A' },
        confidence: 'high', reviewStatus: 'requires_confirmation', note
      };
      if (isEmpty(property[propertyKey])) {
        property[propertyKey] = candidateKey === 'buildingFootprintSqm' ? Number(proposed) : String(proposed);
        fieldEvidence(property, propertyKey, evidence);
        stats[counter]++;
      } else if (String(property[propertyKey]) !== String(proposed)) {
        property.fieldConflicts = Array.isArray(property.fieldConflicts) ? property.fieldConflicts : [];
        const conflict = { field: propertyKey, existingValue: property[propertyKey], proposedValue: proposed, evidence };
        if (!property.fieldConflicts.some(item => JSON.stringify(item) === JSON.stringify(conflict))) {
          property.fieldConflicts.push(conflict);
          stats.fieldConflictsAdded++;
          addFlag(property, 'gwr_building_field_conflict_requires_confirmation');
        }
      }
    }

    const unit = research.unitAttribution || {};
    const gwrCandidates = Array.isArray(unit.candidates) ? unit.candidates : [];
    if (unit.uniqueRoomsAreaSignal === true) stats.uniqueRoomsAreaSignalCards++;
    const matching = gwrCandidates.filter(row =>
      numberValue(row.rooms) === numberValue(property.rooms) &&
      numberValue(row.areaSqm) === numberValue(property.areaSqm)
    );
    if (unit.uniqueRoomsAreaSignal === true && matching.length === 1 && matching[0].EWID) {
      const row = matching[0];
      const official = property.officialGwr && typeof property.officialGwr === 'object' ? property.officialGwr : {};
      const existingEwid = official.identity?.EWID || official.dwelling?.identity?.EWID;
      const existingEgid = official.identity?.EGID || official.dwelling?.identity?.EGID;
      const existingDwelling = official.dwelling?.dwelling || official.dwelling || {};
      const alreadyReviewed = official.dwellingAttribution?.reviewStatus === 'requires_confirmation';
      if (!isEmpty(official.dwelling) && String(existingEwid) === String(row.EWID) &&
          (!existingEgid || String(existingEgid) === String(row.EGID))) {
        if (!alreadyReviewed) stats.existingDwellingMatchesMarkedForReview++;
        const source = official.source || official.dwelling?.source || candidateGwr?.source ||
          { sourceUrl: SOURCE_URL, dataset: 'Federal Register of Buildings and Dwellings (GWR), public access level A' };
        const sourceMeta = { url: source.sourceUrl || SOURCE_URL, title: 'Swiss Federal Statistical Office — GWR public access level A' };
        official.dwellingAttribution = {
          ...(official.dwellingAttribution || {}),
          status: 'PROVISIONAL_REQUIRES_CONFIRMATION',
          method: 'unique_exact_rooms_and_area_match_within_exact_building_entrance',
          confidence: 'high', reviewStatus: 'requires_confirmation',
          candidateCount: gwrCandidates.length,
          note: 'Existing GWR EWID agrees with the unique candidate matching both canonical rooms and dwelling area at the exact building entrance. Human confirmation remains required.'
        };
        official.reviewStatus = 'requires_confirmation';
        official.reviewNote = 'Existing GWR dwelling match aligns with the unique exact room-count + living-area candidate. Human confirmation required.';
        addFlag(property, 'gwr_dwelling_attribution_requires_confirmation');
        fieldEvidence(property, 'gwrDwellingAttribution', {
          source: sourceMeta, confidence: 'high', reviewStatus: 'requires_confirmation',
          note: 'Existing EWID ' + row.EWID + ' agrees with the only candidate matching rooms ' + row.rooms + ' and area ' + row.areaSqm + ' m² at the exact matched entrance.'
        });
        const floor = floorLabel(row.floorCode);
        const floorEvidence = {
          source: sourceMeta, confidence: 'high', reviewStatus: 'requires_confirmation',
          note: 'GWR floor code ' + row.floorCode + ' for EWID ' + row.EWID + '; the dwelling match remains provisional.'
        };
        if (isEmpty(property.dwellingFloorText)) {
          property.dwellingFloorText = floor;
          fieldEvidence(property, 'dwellingFloorText', floorEvidence);
          stats.dwellingFloorFieldsAdded++;
        }
        const statusCode = existingDwelling.status || existingDwelling.dwellingStatus;
        if (isEmpty(property.dwellingStatusText) && String(statusCode || '') === '3004') {
          property.dwellingStatusText = 'GWR status 3004 — existing dwelling (requires confirmation)';
          fieldEvidence(property, 'dwellingStatusText', floorEvidence);
          stats.dwellingStatusFieldsAdded++;
        }
        const quote = 'GWR dwelling EWID ' + row.EWID + ' matches the unique room-count + area candidate: ' +
          row.rooms + ' rooms; ' + row.areaSqm + ' m²; floor code ' + row.floorCode +
          '; dwelling construction year ' + String(row.dwellingYear || existingDwelling.yearOfConstruction || 'not recorded') +
          '. Existing EWID retained provisionally; requires confirmation.';
        if (sourceEvidence(property, {
          sourceId: 'gwr-dwelling-' + String(row.EGID) + '-' + String(row.EWID),
          url: source.sourceUrl || SOURCE_URL, title: 'Swiss Federal Statistical Office — GWR dwelling candidate',
          quote, retrievedAt: source.retrievedAt || null, confidence: 'high',
          identityEligible: false, sourceType: 'provisional_gwr_dwelling_attribution',
          reviewStatus: 'requires_confirmation'
        })) stats.gwrEvidenceRecordsAdded++;
      }
    }
    if (unit.uniqueRoomsAreaSignal === true && matching.length === 1 && matching[0].EWID) {
      const row = matching[0];
      const old = property.officialGwr && typeof property.officialGwr === 'object' ? property.officialGwr : {};
      const oldEgid = old.identity?.EGID;
      const oldDwellingEmpty = isEmpty(old.dwelling) || (old.dwelling && typeof old.dwelling === 'object' && !Array.isArray(old.dwelling) && Object.keys(old.dwelling).length === 0);
      if ((!oldEgid || String(oldEgid) === String(row.EGID)) && oldDwellingEmpty) {
        const source = candidateGwr?.source || { sourceUrl: SOURCE_URL, dataset: 'Federal Register of Buildings and Dwellings (GWR), public access level A' };
        const identity = {
          ...(old.identity || {}),
          EGID: row.EGID || old.identity?.EGID,
          EGAID: row.EGAID || old.identity?.EGAID,
          EWID: row.EWID,
          ...(old.identity?.EGRID ? { EGRID: old.identity.EGRID } : {}),
          ...(old.identity?.parcelNumber ? { parcelNumber: old.identity.parcelNumber } : {})
        };
        const dwelling = {
          yearOfConstruction: row.dwellingYear || null,
          rooms: String(row.rooms),
          areaM2: String(row.areaSqm),
          floorCode: String(row.floorCode)
        };
        property.officialGwr = {
          ...old, identity,
          dwellingCount: old.dwellingCount ?? gwrCandidates.length,
          dwelling: { identity, dwelling, source, evidenceStatus: 'official_public_register_record' },
          dwellingAttribution: {
            status: 'PROVISIONAL_REQUIRES_CONFIRMATION',
            method: 'unique_exact_rooms_and_area_match_within_exact_building_entrance',
            confidence: 'high', reviewStatus: 'requires_confirmation',
            candidateCount: gwrCandidates.length,
            note: 'Exactly one GWR dwelling candidate at the exact matched building entrance has both the canonical room count and dwelling area. EWID is provisional, not confirmed unit identity.'
          },
          source: old.source || source,
          matchMethod: old.matchMethod || 'exact_address_building_only',
          matchConfidence: old.matchConfidence || 'high',
          reviewStatus: 'requires_confirmation',
          reviewNote: 'Provisional dwelling-level candidate selected by unique exact room-count + living-area match within the exact building entrance. Human confirmation required.'
        };
        addFlag(property, 'gwr_dwelling_attribution_requires_confirmation');
        const sourceMeta = { url: source.sourceUrl || SOURCE_URL, title: 'Swiss Federal Statistical Office — GWR public access level A' };
        fieldEvidence(property, 'gwrDwellingAttribution', {
          source: sourceMeta, confidence: 'high', reviewStatus: 'requires_confirmation',
          note: 'Provisional EWID ' + row.EWID + ': unique match on rooms ' + row.rooms + ' and area ' + row.areaSqm + ' m² within the exact building entrance.'
        });
        fieldEvidence(property, 'rooms', {
          source: sourceMeta, confidence: 'high', reviewStatus: 'requires_confirmation',
          note: 'Canonical room count matches the only GWR dwelling candidate with this room-count + area combination at the matched building entrance.'
        });
        fieldEvidence(property, 'areaSqm', {
          source: sourceMeta, confidence: 'high', reviewStatus: 'requires_confirmation',
          note: 'Canonical living area matches the only GWR dwelling candidate with this room-count + area combination at the matched building entrance.'
        });
        const floor = floorLabel(row.floorCode);
        const floorEvidence = {
          source: sourceMeta, confidence: 'high', reviewStatus: 'requires_confirmation',
          note: 'GWR floor code ' + row.floorCode + ' for provisional EWID ' + row.EWID + '; official code mapping used, apartment attribution still requires confirmation.'
        };
        if (isEmpty(property.dwellingFloorText)) {
          property.dwellingFloorText = floor;
          fieldEvidence(property, 'dwellingFloorText', floorEvidence);
        } else if (!floorEquivalent(property.dwellingFloorText, row.floorCode)) {
          property.fieldConflicts = Array.isArray(property.fieldConflicts) ? property.fieldConflicts : [];
          const conflict = { field: 'dwellingFloorText', existingValue: property.dwellingFloorText, proposedValue: floor, evidence: floorEvidence };
          if (!property.fieldConflicts.some(item => JSON.stringify(item) === JSON.stringify(conflict))) {
            property.fieldConflicts.push(conflict);
            stats.fieldConflictsAdded++;
          }
        }
        const quote = 'Provisional GWR dwelling match: EWID ' + row.EWID + '; ' + row.rooms + ' rooms; ' + row.areaSqm +
          ' m²; floor code ' + row.floorCode + '; dwelling construction year ' + String(row.dwellingYear || 'not recorded') +
          '. Unique exact room-count + area match within the exact building entrance. Requires confirmation.';
        if (sourceEvidence(property, {
          sourceId: 'gwr-dwelling-' + String(row.EGID) + '-' + String(row.EWID),
          url: source.sourceUrl || SOURCE_URL, title: 'Swiss Federal Statistical Office — GWR dwelling candidate',
          quote, retrievedAt: source.retrievedAt || null, confidence: 'high',
          identityEligible: false, sourceType: 'provisional_gwr_dwelling_attribution',
          reviewStatus: 'requires_confirmation'
        })) stats.gwrEvidenceRecordsAdded++;
        stats.provisionalGwrDwellingAttributions++;
      }
    }

    const leads = Array.isArray(research.featureLeads) ? research.featureLeads : [];
    if (leads.length) {
      stats.amenityLeadCards++;
      stats.amenityLeadMentions += leads.length;
      const features = [...new Set(leads.map(item => String(item.feature || '').trim()).filter(Boolean))];
      const summary = 'Possible features (requires confirmation): ' +
        features.map(feature => featureLabels[feature] || feature).join(', ') + '.';
      const oldCharacteristics = isEmpty(property.backupCharacteristics) ? '' : String(property.backupCharacteristics).trim();
      if (!oldCharacteristics.toLocaleLowerCase('ru').includes(summary.toLocaleLowerCase('ru'))) {
        property.backupCharacteristics = oldCharacteristics ? oldCharacteristics + '; ' + summary : summary;
      }
      addFlag(property, 'feature_leads_require_confirmation');
      for (const lead of leads) {
        for (const item of (lead.evidence || [])) {
          const sourceId = 'valuation-feature-' + String(lead.feature || 'unknown') + '-' + String(item.sourceId || 'source');
          if (sourceEvidence(property, {
            sourceId, url: item.url || null, title: item.title || 'Feature candidate source',
            quote: item.quote || '', matchedText: item.matchedText || [],
            confidence: 'unassessed', identityEligible: false,
            sourceType: 'valuation_feature_lead', reviewStatus: 'requires_confirmation',
            feature: lead.feature || null
          })) stats.featureEvidenceRecordsAdded++;
        }
      }
    }
    property.updatedAt = now;
  }

  const afterIds = properties.map(row => row.propertyId);
  if (afterIds.length !== beforeIds.length || afterIds.some((id, index) => id !== beforeIds[index])) fail('Refusing canonical write: propertyId order/set changed.');
  if (stats.uniqueRoomsAreaSignalCards !== Number(candidateManifest.metrics.uniqueRoomsAreaSignalCards)) fail('Unique GWR room+area signal count differs from candidate manifest metrics.');
  if (stats.amenityLeadCards !== Number(candidateManifest.metrics.featureLeadCards) ||
      stats.amenityLeadMentions !== Number(candidateManifest.metrics.featureLeadMentions)) fail('Amenity lead counts differ from candidate manifest metrics.');
  return { properties, stats };
}

function gitBlobSha(text) {
  const size = Buffer.byteLength(text, 'utf8');
  return createHash('sha1').update('blob ' + size + '\0').update(text, 'utf8').digest('hex');
}
function writeAtomic(path, content) {
  const temp = path + '.tmp';
  writeFileSync(temp, content, 'utf8');
  renameSync(temp, path);
}
function readJsonl(path) {
  return parseJsonl(readFileSync(join(ROOT, path), 'utf8'), path);
}

/** The one-time integration is done when every record it covered carries it; the Owner may have removed records since,
 *  and records promoted from candidates (D-IMMOGR-063) came after it. */
export function valuationAlreadyApplied(all) {
  const rows = all.filter(row => !['promoted_candidate', 'listing_removed'].includes(row.registryStatus));
  return rows.length > 0 && rows.every(row =>
    row.fieldEvidence?.valuationResearch?.integrationVersion === 2 &&
    row.fieldEvidence?.valuationResearch?.sourceManifest === CANDIDATE_MANIFEST);
}

async function main() {
  const registryText = readFileSync(join(ROOT, REGISTRY), 'utf8');
  const registryManifest = JSON.parse(readFileSync(join(ROOT, REGISTRY_MANIFEST), 'utf8'));
  const candidateManifest = JSON.parse(readFileSync(join(ROOT, CANDIDATE_MANIFEST), 'utf8'));
  const existing = parseJsonl(registryText, REGISTRY);
  if (valuationAlreadyApplied(existing)) {
    console.log(JSON.stringify({ status: 'ALREADY_APPLIED', cards: existing.length, propertyIdSetPreserved: true }, null, 2));
    return;
  }
  const priorApplied = existing.length === 563 && existing.every(row =>
    row.fieldEvidence?.valuationResearch?.integrationStatus === 'INTEGRATED_AS_REVIEW_METADATA' &&
    row.fieldEvidence?.valuationResearch?.sourceManifest === CANDIDATE_MANIFEST
  );
  if (!priorApplied && gitBlobSha(registryText) !== candidateManifest.sourceRegistrySha) fail('Canonical registry blob does not match sourceRegistrySha in the valuation candidate manifest.');
  if (!Array.isArray(candidateManifest.shards) || candidateManifest.shards.length !== 12) fail('Candidate manifest must reference exactly 12 JSONL shards.');
  const candidateRows = candidateManifest.shards.flatMap(readJsonl);
  const result = enrichCanonicalRegistry(existing, candidateRows, candidateManifest);
  const output = result.properties.map(row => JSON.stringify(row)).join('\n') + '\n';
  parseJsonl(output, 'enriched canonical registry');
  const now = new Date().toISOString();
  registryManifest.generatedAt = now;
  const priorMetrics = registryManifest.enrichmentApplied || {};
  registryManifest.enrichmentApplied = priorApplied ? {
    ...priorMetrics,
    integrationVersion: 2,
    lastReconciledAt: now,
    uniqueRoomsAreaSignalCards: result.stats.uniqueRoomsAreaSignalCards,
    existingDwellingMatchesMarkedForReview: result.stats.existingDwellingMatchesMarkedForReview,
    dwellingFloorFieldsAdded: result.stats.dwellingFloorFieldsAdded,
    dwellingStatusFieldsAdded: result.stats.dwellingStatusFieldsAdded,
    additionalGwrEvidenceRecordsAdded: result.stats.gwrEvidenceRecordsAdded
  } : {
    sourceManifest: CANDIDATE_MANIFEST,
    sourceCandidateCommit: candidateManifest.sourceCommit,
    appliedAt: now,
    integrationVersion: 2,
    ...result.stats,
    unitAttributionPolicy: 'Only a unique exact room-count + living-area match within an exact building entrance receives a provisional EWID; every such assignment remains requires_confirmation. All other GWR candidates remain review metadata.',
    featurePolicy: 'Amenity leads are surfaced as possible characteristics requiring confirmation, with original quotations and source URLs. No lead is promoted as confirmed.',
    buildingAreaPolicy: 'GWR building footprint is kept separate from dwelling living area and parcel area.'
  };
  writeAtomic(join(ROOT, REGISTRY), output);
  writeAtomic(join(ROOT, REGISTRY_MANIFEST), JSON.stringify(registryManifest, null, 2) + '\n');
  console.log(JSON.stringify({ status: 'APPLIED', ...result.stats }, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(error.stack || error.message); process.exitCode = 1; });
}
