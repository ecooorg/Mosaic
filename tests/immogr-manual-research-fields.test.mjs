import test from 'node:test';
import assert from 'node:assert/strict';
import { applyManualFieldUpdates, mergeManualContact, normalizeManualContact } from '../scripts/immogr-manual-research-fields.mjs';

test('manual field updates fill empty values and retain per-field provenance', () => {
  const property = { propertyId: 'p-1', areaSqm: null, priceText: 'Not recorded', lastRenovationYear: null, roles: [], reviewFlags: [] };
  const result = applyManualFieldUpdates(property, {
    propertyId: 'p-1',
    sourceUrl: 'https://example.test/gwr',
    sourceTitle: 'Official register',
    fieldUpdates: {
      priceText: { value: 'CHF 1,750 gross/month', evidence: { source: { url: 'https://example.test/listing' }, confidence: 'high', reviewStatus: 'requires_confirmation', note: 'Listing price.' } },
      lastRenovationYear: { value: '2020', evidence: { source: { url: 'https://example.test/listing' }, confidence: 'high', reviewStatus: 'requires_confirmation', note: 'Renovation year.' } },
      roles: { value: [{ name: 'Example agency', role: 'agency' }], evidence: { source: { url: 'https://example.test/listing' }, confidence: 'high', reviewStatus: 'requires_confirmation', note: 'Listing agency.' } },
      areaSqm: {
        value: 82,
        evidence: {
          source: { url: 'https://example.test/gwr', title: 'Official register' },
          confidence: 'high',
          reviewStatus: 'requires_confirmation',
          note: 'Unique dwelling match.'
        }
      }
    }
  });
  assert.deepEqual(result, { applied: 4, conflicts: 0 });
  assert.equal(property.areaSqm, 82);
  assert.equal(property.priceText, 'CHF 1,750 gross/month');
  assert.equal(property.lastRenovationYear, '2020');
  assert.equal(property.roles[0].name, 'Example agency');
  assert.equal(property.fieldEvidence.areaSqm.confidence, 'high');
  assert.ok(property.reviewFlags.includes('manual_field_update_requires_confirmation'));
});

test('manual field updates never overwrite populated values and preserve conflicts', () => {
  const property = { propertyId: 'p-2', areaSqm: 75 };
  const row = {
    propertyId: 'p-2',
    fieldUpdates: {
      areaSqm: {
        value: 82,
        evidence: { source: { url: 'https://example.test/gwr' }, confidence: 'medium' }
      }
    }
  };
  const first = applyManualFieldUpdates(property, row);
  const second = applyManualFieldUpdates(property, row);
  assert.equal(property.areaSqm, 75);
  assert.equal(property.fieldConflicts.length, 1);
  assert.equal(first.conflicts, 1);
  assert.equal(second.conflicts, 1);
});

test('manual field updates reject fields outside the allowlist', () => {
  assert.throws(() => applyManualFieldUpdates({ propertyId: 'p-3' }, {
    propertyId: 'p-3',
    fieldUpdates: { ownerName: { value: 'Not allowed' } }
  }), /Unsupported manual field update/);
});

test('placeholder strings such as Not recorded are treated as empty values', () => {
  const property = { propertyId: 'p-4', priceText: 'Not recorded' };
  const result = applyManualFieldUpdates(property, {
    propertyId: 'p-4',
    fieldUpdates: { priceText: { value: 'CHF 900/month' } }
  });
  assert.equal(result.applied, 1);
  assert.equal(property.priceText, 'CHF 900/month');
});


test('manual contact integration preserves explicit host role, directness and per-contact source provenance', () => {
  const contact = normalizeManualContact({
    type: 'email', value: 'host@example.ch', name: 'Liliane Krauss', role: 'host',
    directness: 'direct_host_contact', confidence: 'high', reviewStatus: 'requires_confirmation',
    source: { url: 'https://example.ch/property', title: 'Exact property page' },
    note: 'Named host on the exact property page.'
  }, { sourceUrl: 'https://fallback.example.ch', sourceTitle: 'Fallback source' });
  assert.equal(contact.type, 'email');
  assert.equal(contact.value, 'host@example.ch');
  assert.equal(contact.role, 'host');
  assert.equal(contact.directness, 'direct_host_contact');
  assert.equal(contact.confidence, 'high');
  assert.equal(contact.source.url, 'https://example.ch/property');
  assert.equal(contact.sources[0].title, 'Exact property page');
  assert.equal(normalizeManualContact({ type: 'phone', value: '123', role: 'host' }), null);
});


test('manual contact recheck upgrades an existing public number with a verified host role and adds source provenance', () => {
  const existing = {
    type: 'phone', value: '+41 (0)78 794 42 81', role: 'public_contact_role_unverified',
    directness: 'public_contact_role_unverified', confidence: 'unassessed',
    source: { url: 'https://example.ch/directory', title: 'Old directory' },
    sources: [{ url: 'https://example.ch/directory', title: 'Old directory' }]
  };
  const candidate = normalizeManualContact({
    type: 'phone', value: '+41 78 794 42 81', name: 'Liliane Krauss', role: 'host',
    directness: 'direct_host_contact', confidence: 'high',
    source: { url: 'https://example.ch/property', title: 'Exact property page' }
  });
  assert.equal(mergeManualContact(existing, candidate), true);
  assert.equal(existing.role, 'host');
  assert.equal(existing.directness, 'direct_host_contact');
  assert.equal(existing.confidence, 'high');
  assert.ok(existing.sources.some(source => source.url === 'https://example.ch/property'));
});


test('manual contact normalizer accepts a public listing route without treating the advertiser as an owner', () => {
  const route = normalizeManualContact({
    type: 'website', value: 'https://example.ch/listing/123', name: 'Amanda Ribeiro',
    role: 'listing_contact_route', directness: 'public_listing_contact',
    confidence: 'high', reviewStatus: 'requires_confirmation',
    source: { url: 'https://example.ch/listing/123', title: 'Exact property listing' }
  });
  assert.equal(route.type, 'website');
  assert.equal(route.role, 'listing_contact_route');
  assert.equal(route.directness, 'public_listing_contact');
  assert.equal(route.name, 'Amanda Ribeiro');
});


test('manual contact normalizer preserves the explicit address-candidate relationship category', () => {
  const candidate = normalizeManualContact({
    type: 'phone', value: '+41 79 432 32 01', name: 'Public directory entry',
    role: 'public_contact_role_unverified', directness: 'address_candidate',
    confidence: 'medium', reviewStatus: 'requires_confirmation',
    source: { url: 'https://example.ch/directory', title: 'Exact-address public directory' }
  });
  assert.equal(candidate.directness, 'address_candidate');
  assert.equal(candidate.role, 'public_contact_role_unverified');
  assert.equal(candidate.confidence, 'low');
  assert.equal(candidate.reviewStatus, 'requires_confirmation');
  assert.match(candidate.note, /^Requires clarification:/);
});

test('exact-address phone and email candidates are retained but forcibly marked for clarification', () => {
  for (const raw of [
    { type: 'phone', value: '+41 79 432 32 01', directness: 'address_candidate', confidence: 'high', reviewStatus: 'confirmed' },
    { type: 'email', value: 'contact@example.ch', directness: 'address_candidate', confidence: 'high', reviewStatus: 'confirmed' }
  ]) {
    const contact = normalizeManualContact(raw, { sourceUrl: 'https://example.ch/address', sourceTitle: 'Exact address source' });
    assert.ok(contact);
    assert.equal(contact.directness, 'address_candidate');
    assert.equal(contact.confidence, 'low');
    assert.equal(contact.reviewStatus, 'requires_confirmation');
    assert.match(contact.note, /^Requires clarification:/);
    assert.equal(contact.source.url, 'https://example.ch/address');
  }
});


test('manual contact merge appends new provenance notes without discarding the original note', () => {
  const existing = {
    type: 'website', value: 'https://nocasa.example/contact',
    role: 'public_contact_role_unverified', directness: 'intermediary_contact',
    confidence: 'low', note: 'Original building-level note.',
    source: { url: 'https://nocasa.example/contact', title: 'Original source' },
    sources: [{ url: 'https://nocasa.example/contact', title: 'Original source' }]
  };
  const candidate = {
    type: 'website', value: 'https://nocasa.example/contact',
    role: 'public_contact_role_unverified', directness: 'intermediary_contact',
    confidence: 'medium', reviewStatus: 'requires_confirmation',
    note: 'Correction: official privacy notice prohibits advertising use.',
    source: { url: 'https://nocasa.example/privacy', title: 'Official privacy notice' },
    sources: [{ url: 'https://nocasa.example/privacy', title: 'Official privacy notice' }]
  };
  assert.equal(mergeManualContact(existing, candidate), true);
  assert.match(existing.note, /Original building-level note/);
  assert.match(existing.note, /Correction: official privacy notice prohibits advertising use/);
  assert.ok(existing.note.indexOf('Correction: official privacy notice prohibits advertising use') < existing.note.indexOf('Original building-level note.'));
  assert.equal(existing.confidence, 'medium');
  const mergedNote = existing.note;
  assert.equal(mergeManualContact(existing, candidate), false);
  assert.equal(existing.note, mergedNote);
});
