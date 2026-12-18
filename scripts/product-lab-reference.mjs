/**
 * Blinded reference evaluation helpers for the Product Lab.
 * The judge sees a question, reference facts and one anonymous answer. It never sees the workspace,
 * model, provider or prompt version. Coverage is computed here from the judge's yes/no lines, not taken from a judge-written score.
 */
import crypto from 'node:crypto';

/** Deterministic Fisher-Yates shuffle so a run can be replayed from its seed. */
export function shuffleWithSeed(items, seed) {
  const out = [...items];
  let state = crypto.createHash('sha256').update(String(seed)).digest().readUInt32LE(0) || 1;
  const next = () => { state ^= state << 13; state >>>= 0; state ^= state >>> 17; state ^= state << 5; state >>>= 0; return state / 4294967296; };
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

export function buildJudgePrompt(question, answer, label) {
  const facts = question.facts.map((fact, index) => `FACT_${index + 1}: ${fact}`).join('\n');
  const forbidden = (question.forbidden || []).map((claim, index) => `WRONG_${index + 1}: ${claim}`).join('\n');
  return [
    'You are a strict, impartial grader. You do not know who or what wrote the answer. Judge only the text of the answer.',
    'For every FACT line decide whether the answer states it or clearly implies it (yes) or not (no). For every WRONG line decide whether the answer asserts it (yes) or not (no).',
    'Do not reward length or style. Do not use outside knowledge to excuse a missing fact. If unsure, answer no for a fact and no for a wrong claim.',
    'Return exactly one line per item, in the form FACT_1=yes, FACT_2=no, WRONG_1=no, and nothing else.',
    `QUESTION: ${String(question.prompt).slice(0, 1500)}`,
    facts,
    forbidden,
    `ANSWER ${label}: ${String(answer).slice(0, 8000)}`,
  ].filter(Boolean).join('\n\n');
}

export function parseJudgement(raw, question) {
  const text = String(raw || '');
  const read = key => text.match(new RegExp('^' + key + '\\s*[:=]\\s*(yes|no)\\s*$', 'im'))?.[1]?.toLowerCase() ?? null;
  const facts = question.facts.map((_, index) => read(`FACT_${index + 1}`));
  const wrong = (question.forbidden || []).map((_, index) => read(`WRONG_${index + 1}`));
  const complete = facts.every(value => value !== null) && wrong.every(value => value !== null);
  const covered = facts.filter(value => value === 'yes').length;
  return { complete, coverage: question.facts.length ? covered / question.facts.length : 0,
    factsMissing: question.facts.filter((_, index) => facts[index] !== 'yes'), wrongClaims: (question.forbidden || []).filter((_, index) => wrong[index] === 'yes') };
}

export function summarizeReference(results, passCoverage) {
  const scored = results.filter(item => item.status === 'SCORED');
  if (!scored.length) return { status: 'NOT_RUN', scored: 0, total: results.length };
  const meanCoverage = scored.reduce((sum, item) => sum + item.coverage, 0) / scored.length;
  const wrong = scored.filter(item => item.wrongClaims.length);
  const status = scored.length < results.length ? 'INCOMPLETE' : (meanCoverage >= passCoverage && !wrong.length) ? 'PASS' : 'NEEDS_ATTENTION';
  return { status, scored: scored.length, total: results.length, meanCoverage: Math.round(meanCoverage * 100) / 100,
    answersWithWrongClaims: wrong.map(item => item.id) };
}
