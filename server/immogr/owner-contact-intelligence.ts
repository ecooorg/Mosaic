import type { SourceObservation } from './source-first.ts';
import type { PropertyIdentityCandidate } from './property-registry.ts';

export type PublicContactCandidate = {
  propertyKey: string;
  contactType: 'email' | 'phone';
  contactValue: string;
  role: 'owner_landlord' | 'host' | 'property_manager' | 'agency' | 'platform' | 'tourism_office' | 'source_publisher' | 'unknown';
  directness: 'direct_owner_contact' | 'direct_host_contact' | 'intermediary_contact' | 'public_contact_unclassified';
  roleConfidence: 'explicit_text' | 'source_context' | 'unknown';
  sourceUrl: string;
  sourceId: string;
  observedAt: string;
  evidenceQuote: string;
  verifiedOwnerContact: boolean;
};

const emailPattern = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const phonePattern = /(?:\+\d{1,3}[\s()./-]*)?(?:\(?\d{2,4}\)?[\s()./-]*)\d{2,4}[\s()./-]*\d{2,4}(?:[\s()./-]*\d{2,4})?/g;

function canonicalContact(value: string, type: 'email'|'phone'): string {
  return type === 'email' ? value.trim().toLowerCase() : value.replace(/[^+\d]/g, '');
}

function roleFor(text: string): { role: PublicContactCandidate['role']; directness: PublicContactCandidate['directness']; confidence: PublicContactCandidate['roleConfidence'] } {
  if (/eigent[uü]mer|owner|landlord|vermieter(?:in)?/i.test(text)) return { role:'owner_landlord', directness:'direct_owner_contact', confidence:'explicit_text' };
  if (/gastgeber|host|ferienwohnungsbesitzer|privatvermieter/i.test(text)) return { role:'host', directness:'direct_host_contact', confidence:'explicit_text' };
  if (/verwaltung|property.?management|hausverwaltung|manager|betreuung/i.test(text)) return { role:'property_manager', directness:'intermediary_contact', confidence:'explicit_text' };
  if (/agentur|agency|immobilienmakler|broker|vermittlung/i.test(text)) return { role:'agency', directness:'intermediary_contact', confidence:'explicit_text' };
  if (/booking\.com|airbnb|vrbo|plattform|platform/i.test(text)) return { role:'platform', directness:'intermediary_contact', confidence:'explicit_text' };
  if (/tourismus(?:büro|office)|guest.?information|verkehrsverein/i.test(text)) return { role:'tourism_office', directness:'intermediary_contact', confidence:'explicit_text' };
  if (/kontakt|contact|impressum|publisher|herausgeber|redaktion/i.test(text)) return { role:'source_publisher', directness:'intermediary_contact', confidence:'source_context' };
  return { role:'unknown', directness:'public_contact_unclassified', confidence:'unknown' };
}

function quoteAround(text: string, value: string): string {
  const index = text.toLowerCase().indexOf(value.toLowerCase());
  return index < 0 ? text.slice(0, 280) : text.slice(Math.max(0,index-120), Math.min(text.length,index+value.length+160)).replace(/\s+/g,' ').trim();
}

export function extractPublicContactCandidates(propertyCandidates: readonly PropertyIdentityCandidate[], observations: readonly SourceObservation[]): PublicContactCandidate[] {
  const propertySourceMap = new Map<string, Set<string>>();
  for (const property of propertyCandidates) propertySourceMap.set(property.propertyKey, new Set(property.sourceUrls.map(url => url.replace(/#.*$/,'').replace(/\/$/,''))));
  const contacts: PublicContactCandidate[] = [];
  for (const observation of observations) {
    const pageText = observation.pageText || '';
    if (!pageText || !observation.finalUrl) continue;
    const sourceUrl = observation.finalUrl.replace(/#.*$/,'').replace(/\/$/,'');
    const matchingProperties = propertyCandidates.filter(property => propertySourceMap.get(property.propertyKey)?.has(sourceUrl));
    if (!matchingProperties.length) continue;
    const matches = [
      ...[...pageText.matchAll(emailPattern)].map(match => ({ type:'email' as const, value:match[0] })),
      ...[...pageText.matchAll(phonePattern)].map(match => ({ type:'phone' as const, value:match[0] })),
    ];
    for (const match of matches) {
      const value = canonicalContact(match.value, match.type);
      if (match.type === 'phone' && value.replace(/\D/g,'').length < 8) continue;
      const evidenceQuote = quoteAround(pageText, match.value);
      if (match.type === 'phone' && /(?:belegungskalender|kalender|calendar|availability|check.?in|check.?out|reservation|buchung|datum|date|copyright)/i.test(evidenceQuote)) continue;
      const localRole = roleFor(evidenceQuote);
      for (const property of matchingProperties) {
        const item: PublicContactCandidate = {
          propertyKey: property.propertyKey,
          contactType: match.type,
          contactValue: value,
          role: localRole.role,
          directness: localRole.directness,
          roleConfidence: localRole.confidence,
          verifiedOwnerContact: localRole.role === 'owner_landlord' && localRole.confidence === 'explicit_text',
          sourceUrl,
          sourceId: observation.sourceId,
          observedAt: observation.httpStatus ? (observation as any).fetchedAt || new Date().toISOString() : new Date().toISOString(),
          evidenceQuote,
        };
        if (!contacts.some(old => old.propertyKey===item.propertyKey && old.contactType===item.contactType && old.contactValue===item.contactValue && old.sourceUrl===item.sourceUrl)) contacts.push(item);
      }
    }
  }
  return contacts;
}
