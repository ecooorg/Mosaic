const ALLOWED_FIELDS = new Set([
  'address',
  'rooms',
  'areaSqm',
  'priceText',
  'lastRenovationYear',
  'roles',
  'buildingYear',
  'buildingAreaSqm',
  'buildingFloors',
  'mapReference',
  'officialGwr',
  'dwellingFloorText',
  'dwellingStatusText',
  'buildingCategoryText',
  'buildingClassText'
]);

const isEmpty = value => value === undefined || value === null || value === '' ||
  (typeof value === 'string' && /^(not recorded|not specified|unknown|na|—|-)$/i.test(value.trim())) ||
  (Array.isArray(value) && value.length === 0);

const stable = value => JSON.stringify(value);

export function applyManualFieldUpdates(property, row) {
  const updates = row.fieldUpdates ?? {};
  if (!updates || typeof updates !== 'object' || Array.isArray(updates)) {
    throw new Error('fieldUpdates must be an object for ' + row.propertyId);
  }

  let applied = 0;
  let conflicts = 0;
  for (const [field, raw] of Object.entries(updates)) {
    if (!ALLOWED_FIELDS.has(field)) {
      throw new Error('Unsupported manual field update "' + field + '" for ' + row.propertyId);
    }
    const descriptor = raw && typeof raw === 'object' && !Array.isArray(raw) &&
      Object.hasOwn(raw, 'value') ? raw : { value: raw };
    const value = descriptor.value;
    if (isEmpty(value)) continue;

    const evidence = descriptor.evidence ?? {
      source: { url: row.sourceUrl ?? null, title: row.sourceTitle ?? 'Manual public-web research' },
      confidence: 'medium',
      reviewStatus: 'requires_confirmation',
      note: 'Source-backed candidate value; verify unit-level attribution before treating it as confirmed.'
    };

    if (isEmpty(property[field])) {
      property[field] = value;
      property.fieldEvidence = property.fieldEvidence && typeof property.fieldEvidence === 'object'
        ? property.fieldEvidence : {};
      if (!property.fieldEvidence[field]) property.fieldEvidence[field] = evidence;
      if (evidence.reviewStatus === 'requires_confirmation') {
        property.reviewFlags = Array.isArray(property.reviewFlags) ? property.reviewFlags : [];
        if (!property.reviewFlags.includes('manual_field_update_requires_confirmation')) {
          property.reviewFlags.push('manual_field_update_requires_confirmation');
        }
      }
      applied++;
      continue;
    }

    if (stable(property[field]) !== stable(value)) {
      property.fieldConflicts = Array.isArray(property.fieldConflicts) ? property.fieldConflicts : [];
      const conflict = {
        field,
        existingValue: property[field],
        proposedValue: value,
        evidence
      };
      if (!property.fieldConflicts.some(item => stable(item) === stable(conflict))) {
        property.fieldConflicts.push(conflict);
      }
      conflicts++;
    }
  }

  return { applied, conflicts };
}


const CONTACT_ROLES = new Set(['owner_landlord', 'host', 'property_manager', 'agency', 'platform', 'tourism_office', 'listing_contact_route', 'private_subletting_advertiser', 'viewing_contact', 'public_contact_role_unverified']);
const CONTACT_DIRECTNESS = new Set(['direct_owner_contact', 'direct_host_contact', 'intermediary_contact', 'public_contact_unclassified', 'public_listing_contact', 'regional_routing_contact', 'address_candidate']);

export function normalizeManualContact(raw, row = {}) {
  const fallbackSource = { url: row.sourceUrl ?? null, title: row.sourceTitle ?? 'Manual public-web research' };
  let type = '';
  let value = '';
  let name = null;
  let role = 'public_contact_role_unverified';
  let directness = 'public_contact_unclassified';
  let confidence = 'medium';
  let reviewStatus = 'requires_confirmation';
  let source = fallbackSource;
  let note = null;

  if (typeof raw === 'string') {
    const email = raw.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0];
    const phone = raw.match(/\+[\d\s().-]{7,}/)?.[0]?.trim().replace(/[.,;]+$/, '').trim();
    type = email ? 'email' : phone ? 'phone' : '';
    value = email || phone || '';
    name = raw.match(/\(([^)]+)\)/)?.[1] || null;
  } else if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    type = String(raw.type || '').toLowerCase().trim();
    value = String(raw.value || '').trim();
    name = typeof raw.name === 'string' ? raw.name.trim() || null : null;
    role = CONTACT_ROLES.has(String(raw.role || '')) ? String(raw.role) : 'public_contact_role_unverified';
    directness = CONTACT_DIRECTNESS.has(String(raw.directness || '')) ? String(raw.directness) : 'public_contact_unclassified';
    confidence = ['high', 'medium', 'low', 'unassessed'].includes(String(raw.confidence || '')) ? String(raw.confidence) : 'medium';
    reviewStatus = String(raw.reviewStatus || 'requires_confirmation');
    source = raw.source && typeof raw.source === 'object' ? {
      url: typeof raw.source.url === 'string' ? raw.source.url : null,
      title: typeof raw.source.title === 'string' ? raw.source.title : 'Manual public-web research'
    } : fallbackSource;
    note = typeof raw.note === 'string' ? raw.note : null;
  }

  if (!value) return null;
  if (type === 'email') {
    if (!/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(value)) return null;
    value = value.toLowerCase();
  } else if (type === 'phone') {
    if ((value.match(/\d/g) || []).length < 7) return null;
  } else if (type === 'website') {
    try {
      const url = new URL(value);
      if (!/^https?:$/.test(url.protocol)) return null;
    } catch { return null; }
  } else return null;

  if (directness === 'address_candidate') {
    confidence = 'low';
    reviewStatus = 'requires_confirmation';
    const clarification = 'Requires clarification: exact-address association only; the person/organisation role and unit-level relationship are not verified.';
    note = note && !note.toLowerCase().startsWith('requires clarification:') ? clarification + ' ' + note : (note || clarification);
  }

  return {
    type, value, ...(name ? { name } : {}), role, directness, source, confidence, reviewStatus,
    ...(note ? { note } : {}),
    sources: [source]
  };
}


export function mergeManualContact(existing, candidate) {
  if (!existing || !candidate) return false;
  let changed = false;
  const unknownRoles = new Set(['', 'unspecified', 'unknown', 'public_contact_role_unverified']);
  const unknownDirectness = new Set(['', 'unknown', 'public_contact_role_unverified', 'public_contact_unclassified']);
  if (candidate.name && !existing.name) { existing.name = candidate.name; changed = true; }
  if (candidate.role && !unknownRoles.has(String(candidate.role)) && unknownRoles.has(String(existing.role || ''))) {
    existing.role = candidate.role; changed = true;
  }
  if (candidate.directness && !unknownDirectness.has(String(candidate.directness)) && unknownDirectness.has(String(existing.directness || ''))) {
    existing.directness = candidate.directness; changed = true;
  }
  const confidenceRank = { unassessed: 0, low: 1, medium: 2, high: 3, confirmed: 4, verified: 5 };
  if ((confidenceRank[candidate.confidence] ?? 0) > (confidenceRank[existing.confidence] ?? 0)) {
    existing.confidence = candidate.confidence; changed = true;
  }
  if (candidate.note) {
    if (!existing.note) { existing.note = candidate.note; changed = true; }
    else if (!String(existing.note).includes(candidate.note)) {
      existing.note = 'Latest source note: ' + candidate.note + ' Previous note: ' + String(existing.note);
      changed = true;
    }
  }
  if (!existing.source && candidate.source) { existing.source = candidate.source; changed = true; }
  const sources = [...(existing.sources || []), ...(existing.source ? [existing.source] : []), ...(candidate.sources || []), ...(candidate.source ? [candidate.source] : [])];
  const unique = [...new Map(sources.filter(Boolean).map(item => [String(item.url || '') + '|' + String(item.title || ''), item])).values()];
  if (JSON.stringify(existing.sources || []) !== JSON.stringify(unique)) { existing.sources = unique; changed = true; }
  return changed;
}
