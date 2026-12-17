import { readFile, appendFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ARCHIVE_LOCALITY_IDS } from '../server/immogr/archive-locality-config.ts';

function parseJsonl(value) {
  return String(value || '').split(/\r?\n/).filter(Boolean).map(line => {
    try { return JSON.parse(line); } catch { return null; }
  }).filter(Boolean);
}
function cardContext(property, documents) {
  const evidence = Array.isArray(property.evidence) ? property.evidence : [];
  const byId = new Map(documents.map(doc => [String(doc.documentId || ''), doc]));
  const chunks = [];
  for (const item of evidence) {
    const doc = byId.get(String(item.documentId || ''));
    const text = String(doc?.extractedText || doc?.text || '');
    const labels = [property.displayName, ...(property.aliases || []), item.entry].filter(Boolean).map(String).sort((a,b)=>b.length-a.length);
    let found = false;
    for (const label of labels) {
      if (label.length < 4) continue;
      const index = text.toLocaleLowerCase().indexOf(label.toLocaleLowerCase());
      if (index >= 0) { chunks.push(text.slice(Math.max(0,index-500),Math.min(text.length,index+1400))); found = true; break; }
    }
    if (!found && item.quote) chunks.push(String(item.quote));
  }
  return chunks.join('\n');
}
export function auditPropertyContactCoverage(localityId, properties, documents) {
  const findings = [];
  for (const property of properties || []) {
    const roles = Array.isArray(property.roles) ? property.roles : [];
    const contacts = Array.isArray(property.contacts) ? property.contacts : [];
    const hasName = roles.some(role => role.name);
    const hasPostal = roles.some(role => role.contactAddress);
    const hasPhone = contacts.some(item => /phone|telephone/i.test(String(item.type)));
    const hasEmail = contacts.some(item => String(item.type).toLowerCase() === 'email');
    if (hasName && hasPostal && hasPhone && hasEmail) continue;
    const sourceQuotes=(property.evidence||[]).map(item=>String(item.quote||'').trim()).filter(Boolean);
    const context = (sourceQuotes.length ? sourceQuotes.join('\\n') : cardContext(property, documents || []).replace(/\bfooter\b[\s\S]*$/i, ''));
    const missing = [];
    const emails = [...context.matchAll(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi)].map(m=>m[0].toLowerCase());
    const phones = [...context.matchAll(/(?:\+41\s*(?:\(0\)\s*)?\d{2}\s*\d{3}\s*\d{2}\s*\d{2}|0\d{2}\s*\d{3}\s*\d{2}\s*\d{2})/g)].map(m=>m[0].replace(/\s+/g,' ').trim());
    const postal = [...context.matchAll(/(?:contact\s+address|kontaktadresse|postal\s+address|adresse\s+des\s+gastgebers)\s*:?\s*([^;|\n]{8,120})/gi)].map(m=>m[1].trim());
    const namedContact = /(?:contact(?: person)?|kontaktperson|gastgeber|host|owner|vermieter)\s*:?\s*[\p{L}][\p{L}.'’ -]{2,70}/iu.test(context);
    if (!hasPhone && phones.length) missing.push('phone');
    if (!hasEmail && emails.length) missing.push('email');
    if (!hasPostal && postal.length) missing.push('contactAddress');
    if (!hasName && namedContact) missing.push('contactName');
    if (missing.length) findings.push({
      localityId, propertyId:property.propertyId, displayName:property.displayName,
      missing, sourceDocuments:[...new Set((property.evidence||[]).map(item=>item.documentId).filter(Boolean))],
      evidenceSignals:{phone:phones.length,email:emails.length,contactAddress:postal.length,namedContact}
    });
  }
  return findings;
}
async function read(path) { try { return await readFile(resolve(path),'utf8'); } catch { return ''; } }
export async function runContactCoverageAudit() {
  const report = { generatedAt:new Date().toISOString(), checkedLocalities:0, checkedCards:0, cardsWithoutAnyContactData:0, cardsWithoutPhoneOrEmail:0, findings:[], byLocality:[], coverageByLocality:[] };
  for (const localityId of ARCHIVE_LOCALITY_IDS) {
    const base=resolve('data/immogr/archive',localityId);
    const [propertiesText,documentsText]=await Promise.all([read(base+'/properties.jsonl'),read(base+'/documents.jsonl')]);
    const properties=parseJsonl(propertiesText), documents=parseJsonl(documentsText);
    report.checkedLocalities++; report.checkedCards+=properties.length;
    const noAny=properties.filter(property=>!(property.roles||[]).some(role=>role.name||role.contactAddress)&&!(property.contacts||[]).length).length;
    const noPhoneOrEmail=properties.filter(property=>!(property.contacts||[]).some(item=>/phone|telephone|email/i.test(String(item.type)))).length;
    report.cardsWithoutAnyContactData+=noAny; report.cardsWithoutPhoneOrEmail+=noPhoneOrEmail;
    if(properties.length)report.coverageByLocality.push({localityId,cards:properties.length,withoutAnyContactData:noAny,withoutPhoneOrEmail:noPhoneOrEmail});
    const findings=auditPropertyContactCoverage(localityId,properties,documents);
    report.findings.push(...findings);
    if(findings.length)report.byLocality.push({localityId,findings:findings.length,missingFields:findings.reduce((acc,row)=>{for(const field of row.missing)acc[field]=(acc[field]||0)+1;return acc;},{})});
  }
  const coverageLines = report.coverageByLocality.map(row =>
    '- '+row.localityId+': '+row.withoutAnyContactData+'/'+row.cards+' cards have no contact data; '+row.withoutPhoneOrEmail+'/'+row.cards+' have no phone/email'
  ).join('\n');
  const omissionLines = report.byLocality.length
    ? report.byLocality.map(row => '- Confirmed omission — '+row.localityId+': '+row.findings+' cards — '+Object.entries(row.missingFields).map(([key,value])=>key+': '+value).join(', ')).join('\n')
    : '- No explicit source-to-card omissions detected in property-specific evidence quotes.';
  const summary=[
    '### ImmoGR contact coverage audit',
    '',
    '- Checked: '+report.checkedCards+' cards across '+report.checkedLocalities+' localities',
    '- Potential source-to-card omissions (explicit signals in property-specific evidence): '+report.findings.length,
    '- Cards with no named contact, contact address, phone or email captured: '+report.cardsWithoutAnyContactData,
    '- Cards with neither phone nor email captured: '+report.cardsWithoutPhoneOrEmail,
    '- Generated: '+report.generatedAt,
    '',
    coverageLines,
    '',
    omissionLines,
    '',
    'This audit only flags contact details visible in archived source text near a matching listing. It does not infer missing details from a property name or use unrelated footer contacts.'
  ].join('\n');
  const redacted = process.env.IMMOGR_CONTACT_AUDIT_REDACTED === '1' || process.env.GITHUB_ACTIONS === 'true';
  const safeReport = {
    generatedAt: report.generatedAt,
    checkedLocalities: report.checkedLocalities,
    checkedCards: report.checkedCards,
    cardsWithoutAnyContactData: report.cardsWithoutAnyContactData,
    cardsWithoutPhoneOrEmail: report.cardsWithoutPhoneOrEmail,
    findingsCount: report.findings.length,
    byLocality: report.byLocality,
    coverageByLocality: report.coverageByLocality,
  };
  console.log(JSON.stringify(redacted ? safeReport : report,null,2));
  if(process.env.GITHUB_STEP_SUMMARY)await appendFile(process.env.GITHUB_STEP_SUMMARY,summary+'\n');
  if (!redacted) for(const row of report.findings.slice(0,30))console.log('::warning::'+row.localityId+' / '+String(row.displayName||row.propertyId).replace(/[\r\n]/g,' ')+' missing '+row.missing.join(', '));
  return report;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await runContactCoverageAudit();
