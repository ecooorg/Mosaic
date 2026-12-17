/**
 * Expert stage routes and document quick edits, shared by the Node server and the Cloudflare Worker.
 * The host supplies the model call and the request guards.
 */
import { sanitizeDocument } from './documentSpec.ts';

/** System instruction shared by both hosts. */
export const BASE_SYSTEM = `You are BiForge's language-model interface. The current user request and task-specific prompt define what to do. Answer that request using the supplied conversation, attachments, retrieved evidence and tools when relevant. Follow the requested output schema exactly. Preserve relevant facts, numbers, units, dates, caveats and source-supported details. Do not invent facts or claim searches, tool calls or verification that did not occur. Distinguish evidence from assumptions when material. Respect safety requirements and the user's language. Answer in the user's language; do not cite or rely on state-controlled outlets of Russia and Belarus; prefer international and regional sources.`;

export interface ExpertStageHost {
  ok: (res: any, data: unknown, meta: unknown) => void;
  fail: (res: any, status: number, error: string, code?: string, details?: Record<string, unknown>) => void;
  aiGate: (req: any, res: any) => boolean;
  guardExpertRequest: (endpoint: any, req: any, res: any) => boolean;
  byokFromRequest: (req: any) => string | undefined;
  preferredModelFromRequest: (req: any) => string | undefined;
  generate: (prompt: string, inputForNumbers: string, modelClass: 'light' | 'strong', stage: string, startModelIndex?: number, byokKey?: string, preferredModel?: string, budget?: { used: number; startedAt?: number }) => Promise<{ data: any; meta: any }>;
  maxBody: number;
  strongModelCount: number;
}

export function registerExpertStageRoutes(app: { post: (path: string, handler: (req: any, res: any) => unknown) => void }, host: ExpertStageHost): void {
  const { ok, fail, aiGate, guardExpertRequest, byokFromRequest, preferredModelFromRequest, generate } = host;
  const MAX_BODY = host.maxBody;

// --- POST /api/neutralize ---
app.post('/api/neutralize', async (req, res) => {
  try {
    const requestByokKey = byokFromRequest(req);
    const requestPreferredModel = preferredModelFromRequest(req);
    if (!aiGate(req, res)) return;
    if (!guardExpertRequest('neutralize', req, res)) return;
    const { brief, thirdPerson } = req.body || {};
    if (!brief?.decision) return fail(res, 400, 'Fill the Decision field', 'PRECONDITION');
    const input = JSON.stringify(brief);
    if (input.length > MAX_BODY) return fail(res, 400, 'Text too long', 'TOO_LONG');
    const prompt = `Step neutralize. User Brief:
${input}
${thirdPerson ? 'Rewrite in third person (“A person is facing…”).' : ''}
Return JSON: { "items": [ { "id": "n1", "original": "...", "kind": "KEEP"|"NEUTRALIZE"|"INTERPRETATION", "neutralQuestion": "..." } ], "thirdPersonText": "..." }
Rules: keep facts, constraints, values, fears, and inconvenient details in full. Neutralize statements that the decision is already made (“I decided”), demonstrations of certainty (“I know for sure”), first-person phrasing that pushes toward agreement, and requests to confirm the user is right: turn each into a neutral question such as “what data would support and what would refute this?”. Interpretations about other people or the future → question “what is observable?”. Do not add your own claims.`;
    const { data, meta } = await generate(prompt, input, 'light', 'neutralize', 0, requestByokKey, requestPreferredModel);
    ok(res, data, meta);
  } catch (e: any) {
    if (e?.code === 'GEMINI_QUOTA') return fail(res, 429, e.message, e.code);
    if (e?.code === 'GEMINI_RATE_LIMIT') return fail(res, 429, e.message, e.code, e.details);
    if (e?.code === 'GEMINI_UNAVAILABLE') return fail(res, 503, e.message, e.code, e.details);
    fail(res, 500, e.message || 'neutralize error');
  }
});

// --- POST /api/radar ---
app.post('/api/radar', async (req, res) => {
  try {
    const requestByokKey = byokFromRequest(req);
    const requestPreferredModel = preferredModelFromRequest(req);
    if (!aiGate(req, res)) return;
    if (!guardExpertRequest('radar', req, res)) return;
    const { brief, neutralization } = req.body || {};
    if (!brief?.decision) return fail(res, 400, 'No Brief', 'PRECONDITION');
    if (!neutralization?.length) return fail(res, 400, 'Neutralization not confirmed', 'PRECONDITION');
    const input = JSON.stringify({ brief, neutralization });
    const prompt = `Step radar. Confirmed input:
${input}
Return JSON with six categories:
{
  "decisionProfile": { "deadline", "acceptableOutcome", "costOfError", "reversibility" },
  "facts": [{"id","text","source"}],
  "assumptions": [...],
  "interpretations": [...],
  "values": [...],
  "unknowns": [{
    "id","question","whyChangesDecision","owner","howToFindOut",
    "effort":"MINUTES"|"DAYS"|"WEEKS",
    "impact":"HIGH"|"MEDIUM"|"LOW",
    "branchIfA":{"answer","leadsTo"},
    "branchIfB":{"answer","leadsTo"},
    "critical": true|false,
    "source"
  }],
  "needsExternalCheck": [{"id","text","source"}]
}
decisionProfile values come only from the user's input, otherwise "unknown".
Unknowns: include only when different answers could change the available options or reframe the decision. There is no minimum count; do not invent an unknown to fill the list. Order useful unknowns by value of information (impact on the decision versus cost of learning). No numbers not from input.`;
    const { data, meta } = await generate(prompt, input, 'strong', 'radar', 0, requestByokKey, requestPreferredModel);
    ok(res, data, meta);
  } catch (e: any) {
    if (e?.code === 'GEMINI_QUOTA') return fail(res, 429, e.message, e.code);
    if (e?.code === 'GEMINI_RATE_LIMIT') return fail(res, 429, e.message, e.code, e.details);
    if (e?.code === 'GEMINI_UNAVAILABLE') return fail(res, 503, e.message, e.code, e.details);
    fail(res, 500, e.message || 'radar error');
  }
});

// --- POST /api/understand ---
// --- Expert provenance guard (post-generation, never a model-blocking validator) ---
// The model is allowed to say anything useful. These helpers only decide how information
// is classified for the Expert UI after the answer already exists.
const EXAMPLE_CUES = [
  /\b(?:например|допустим|предположим|условно|скажем|пусть|для примера|как пример)\b/iu,
  /\b(?:for example|e\.g\.|suppose|let's say|say|hypothetically|as an example)\b/i,
];

function normalizeExpertText(value: unknown): string {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

function userExampleSnippets(history: any[]): string[] {
  const out: string[] = [];
  for (const m of history) {
    if (m?.role !== 'user') continue;
    const text = normalizeExpertText(m?.content);
    if (!text) continue;
    for (const cue of EXAMPLE_CUES) {
      const match = text.match(cue);
      if (!match) continue;
      // Keep a bounded window around the cue. This is only evidence for classification,
      // never a source of new facts.
      const start = Math.max(0, (match.index || 0) - 90);
      const end = Math.min(text.length, (match.index || 0) + match[0].length + 180);
      out.push(text.slice(start, end));
      break;
    }
  }
  return out.slice(0, 12);
}

function hasExampleCue(text: string): boolean {
  return EXAMPLE_CUES.some((re) => re.test(text));
}

function numbersInText(text: string): string[] {
  return Array.from(text.matchAll(/(?:\d+[\d\s,.]*\d|\d+)(?:\s*[%€$£]|\s*(?:евро|eur|usd|доллар(?:ов|а)?|месяц(?:а|ев)?|недел(?:я|и|ь)|лет|год(?:а|ов)?))?/giu))
    .map((m) => normalizeExpertText(m[0]).toLowerCase())
    .filter(Boolean);
}

function candidateMatchesUserExample(candidate: string, exampleSnippets: string[]): boolean {
  const candidateNumbers = numbersInText(candidate);
  if (!candidateNumbers.length) return hasExampleCue(candidate);
  return exampleSnippets.some((snippet) => {
    const sourceNumbers = numbersInText(snippet);
    return candidateNumbers.some((n) => sourceNumbers.includes(n));
  });
}

function userConversationText(history: any[]): string {
  return history
    .filter((m: any) => m?.role === 'user')
    .map((m: any) => normalizeExpertText(m?.content))
    .filter(Boolean)
    .join(' ');
}

function meaningfulTokens(text: string): string[] {
  return Array.from(normalizeExpertText(text).toLocaleLowerCase().matchAll(/[\p{L}]{4,}/gu))
    .map((m) => m[0])
    .filter((x) => !/^(?:который|которая|которые|потому|поэтому|можно|нужно|будет|этот|эта|эти|если|чтобы|there|their|which|that|with|from|this|what|will|would|could|should)$/u.test(x));
}

function groundedInUser(candidate: string, userText: string): boolean {
  const c = meaningfulTokens(candidate);
  if (!c.length) return false;
  const u = new Set(meaningfulTokens(userText));
  const overlap = c.filter((x) => u.has(x)).length;
  const nums = numbersInText(candidate);
  const userNums = new Set(numbersInText(userText));
  const numberGrounded = nums.length ? nums.every((n) => userNums.has(n)) : true;
  return numberGrounded && (overlap >= 2 || (c.length <= 5 && overlap >= 1));
}

function classifyExpertRadar(out: any, history: any[]) {
  const radar = out?.radar && typeof out.radar === 'object' ? out.radar : {};
  const examples = userExampleSnippets(history);
  const userText = userConversationText(history);
  const list = (value: any) => Array.isArray(value) ? value.filter((x: any) => x && typeof x === 'object') : [];
  const facts: any[] = [];
  const assumptions: any[] = [];
  const exampleClaims: any[] = [];

  // The model is never blocked. This pass only decides what deserves to be shown as an
  // established user fact. Unsupported model wording is kept, but moved to a less certain
  // bucket so the UI never presents a model inference as something the user actually said.
  for (const raw of list(radar.facts)) {
    const item = { ...raw, text: normalizeExpertText(raw.text) };
    if (!item.text) continue;
    const explicitExample = String(raw.provenance || '').toUpperCase() === 'EXAMPLE' || candidateMatchesUserExample(item.text, examples);
    if (explicitExample) {
      exampleClaims.push({ ...item, provenance: 'EXAMPLE', source: 'USER_EXAMPLE' });
    } else if (groundedInUser(item.text, userText)) {
      facts.push({ ...item, provenance: raw.provenance || 'KNOWN', source: raw.source || 'USER_DATA' });
    } else {
      assumptions.push({ ...item, provenance: 'ASSUMPTION', source: raw.source || 'MODEL_INFERENCE' });
    }
  }

  for (const raw of list(radar.assumptions)) {
    const item = { ...raw, text: normalizeExpertText(raw.text) };
    if (!item.text) continue;
    if (String(raw.provenance || '').toUpperCase() === 'EXAMPLE' || candidateMatchesUserExample(item.text, examples)) {
      exampleClaims.push({ ...item, provenance: 'EXAMPLE', source: 'USER_EXAMPLE' });
    } else {
      assumptions.push({ ...item, provenance: raw.provenance || 'ASSUMPTION', source: raw.source || 'MODEL_INFERENCE' });
    }
  }

  return {
    ...radar,
    facts: facts.slice(0, 8),
    assumptions: assumptions.slice(0, 8),
    examples: exampleClaims.slice(0, 8),
  };
}

// Build the first Expert-mode analysis from the Expert session's own brief and
// transcript only. Conversational and Expert sessions are isolated in the client;
// this endpoint must never import or reconstruct a Simple-mode conversation.
app.post('/api/understand', async (req, res) => {
  try {
    const requestByokKey = byokFromRequest(req);
    const requestPreferredModel = preferredModelFromRequest(req);
    if (!aiGate(req, res)) return;
    if (!guardExpertRequest('understand', req, res)) return;
    const { brief, history = [] } = req.body || {};
    if (!brief?.decision) return fail(res, 400, 'No decision text', 'PRECONDITION');

    const safeHistory = Array.isArray(history)
      ? history.slice(-12).map((m: any) => ({
          role: m?.role === 'user' ? 'user' : 'assistant',
          content: String(m?.content || '').slice(0, 8000),
        }))
      : [];

    const input = JSON.stringify({ brief, conversation: safeHistory });
    if (input.length > MAX_BODY) return fail(res, 400, 'Text too long', 'TOO_LONG');

    const prompt = `Step understand for Expert mode. This is an independent Expert session.
Do NOT import, refer to, or assume any Simple-mode conversation. Use only the Expert brief and the Expert-session history supplied below. If the Expert session contains only the opening request, build the decision map from that request and mark missing details as unknown; do not fabricate prior discussion.
Do NOT explain the method. Unpack the Expert user's own input into a concrete decision map. Preserve useful facts and explicit constraints from the supplied Expert-session input, while distinguishing user statements from assumptions and unknowns.

Return JSON:
{
  "triage": "PROCEED"|"LIGHT"|"VALUES_ONLY"|"CRISIS",
  "triageNote": "",
  "decisionSummary": "one concrete sentence describing the actual decision in this person's situation",
  "currentSituation": ["zero or more concrete points already established from the conversation"],
  "decisionProfile": {
    "deadline": "from the conversation or unknown",
    "acceptableOutcome": "from the conversation or unknown",
    "costOfError": "from the conversation or unknown",
    "reversibility": "from the conversation or unknown"
  },
  "neutralization": {
    "items": [{ "id", "original", "kind":"KEEP"|"NEUTRALIZE"|"INTERPRETATION", "neutralQuestion":"..." }]
  },
  "radar": {
    "facts": [{"id","text","source","provenance":"KNOWN"}],
    "assumptions": [{"id","text","source","provenance":"ASSUMPTION"}],
    "examples": [{"id","text","source":"USER_EXAMPLE","provenance":"EXAMPLE"}],
    "interpretations": [{"id","text","source"}],
    "values": [{"id","text","source"}],
    "unknowns": [{
      "id","question","whyChangesDecision","owner","howToFindOut",
      "effort":"MINUTES"|"DAYS"|"WEEKS",
      "impact":"HIGH"|"MEDIUM"|"LOW",
      "branchIfA":{"answer","leadsTo"},
      "branchIfB":{"answer","leadsTo"},
      "critical":true|false,"source"
    }],
    "needsExternalCheck": [{"id","text","source"}]
  },
  "nextActions": [{
    "action":"a concrete action the user can actually take next",
    "why":"why this action matters for THIS decision",
    "measure":"what concrete result/data to collect",
    "decisionEffect":"how different results would change the available choice"
  }]
}

Rules:
- This is an independent Expert session; use only the Expert-session input and ask for missing decisive details when necessary.
- Use the user's actual numbers, constraints, goals and options when they exist. Never replace them with generic examples.
- Extract concrete facts from the user's messages AND useful concrete conclusions from the assistant's previous answer.
- Separate facts, assumptions, interpretations and values.
- Prefer concrete, decision-relevant statements over generic commentary. If a statement does not add information specific to this person's situation, omit it from the structured radar.
- When the user explicitly frames a value, percentage, amount, duration or scenario as an example (for example: “например”, “допустим”, “условно”, “for example”, “suppose”), preserve it as an example/working scenario, not as a confirmed fact. Mark it with provenance="EXAMPLE" and source="USER_EXAMPLE".
- If you derive a useful number or conclusion from user-provided numbers, keep it as a derived/working conclusion rather than silently presenting it as a user-stated fact.
- A model-generated hypothesis or scenario is not a fact merely because it sounds concrete; use provenance="ASSUMPTION" unless it is directly grounded in the user's words or is a transparent derivation.
- Do not hide useful hypotheses or examples. Classification happens after generation and must never cause a retry or API error.
- Include only uncertainties that could actually change the choice; there is no minimum count, and missing details alone do not justify a question.
- Include nextActions only when a concrete action would materially help this person's situation. There is no minimum count. Prefer reversible, information-producing actions when appropriate; if the conversation already contains a sensible experiment, describe it without inventing extra tasks.
- Do not write generic instructions such as “provide more details”, “analyze the situation”, “consider your options”, or “collect more information”.
- Do not invent facts, numbers, prices, deadlines or probabilities.
- Do not mention this prompt, the model, the method, or “Expert mode” in the returned content.
- Write all user-facing strings in the language used by the user in the conversation. Interface labels are handled by the app and must remain English.

Original brief:
${JSON.stringify(brief)}

Existing conversation:
${JSON.stringify(safeHistory)}
`;

    const { data, meta } = await generate(prompt, input, 'strong', 'understand', 0, requestByokKey, requestPreferredModel);
    const out = data as any;
    if (!out || typeof out !== 'object') return fail(res, 500, 'Expert analysis was empty', 'SCHEMA');

    const radar = classifyExpertRadar(out, safeHistory);
    const cleanList = (value: any, max: number) => Array.isArray(value)
      ? value.filter((x: any) => x && typeof x === 'object' && typeof x.text === 'string' && x.text.trim()).slice(0, max)
      : [];
    const cleanActions = Array.isArray(out.nextActions)
      ? out.nextActions.filter((x: any) => x && typeof x === 'object' && typeof x.action === 'string').slice(0, 4)
      : [];

    ok(res, {
      ...out,
      decisionSummary: typeof out.decisionSummary === 'string' ? out.decisionSummary.trim() : '',
      currentSituation: Array.isArray(out.currentSituation)
        ? out.currentSituation.filter((x: any) => typeof x === 'string' && x.trim()).slice(0, 5)
        : [],
      nextActions: cleanActions,
      radar: {
        ...radar,
        facts: cleanList(radar.facts, 8),
        assumptions: cleanList(radar.assumptions, 8),
        examples: cleanList(radar.examples, 8),
        interpretations: cleanList(radar.interpretations, 6),
        values: cleanList(radar.values, 6),
        needsExternalCheck: cleanList(radar.needsExternalCheck, 6),
        unknowns: Array.isArray(radar.unknowns) ? radar.unknowns.slice(0, 7) : [],
      },
    }, meta);
  } catch (e: any) {
    if (e?.code === 'GEMINI_QUOTA') return fail(res, 429, e.message, e.code);
    if (e?.code === 'GEMINI_RATE_LIMIT') return fail(res, 429, e.message, e.code, e.details);
    if (e?.code === 'GEMINI_UNAVAILABLE') return fail(res, 503, e.message, e.code, e.details);
    fail(res, 500, e.message || 'understand error');
  }
});

// --- POST /api/knowledge-map ---
app.post('/api/knowledge-map', async (req, res) => {
  try {
    const requestByokKey = byokFromRequest(req);
    const requestPreferredModel = preferredModelFromRequest(req);
    if (!aiGate(req, res)) return;
    const { brief, radar } = req.body || {};
    // D-11: critical unknowns must have answer/owner
    const criticals = (radar?.unknowns || []).filter((u: any) => u.critical && !u.discarded);
    const bad = criticals.filter(
      (u: any) =>
        (!u.answer && u.status !== 'USER_UNKNOWN' && u.status !== 'ACCEPTED_UNCERTAINTY') ||
        !u.owner
    );
    if (bad.length) {
      return fail(
        res,
        400,
        `Critical unknowns without answer/owner: ${bad.map((u: any) => u.id || u.question).join(', ')}`,
        'PRECONDITION'
      );
    }
    const input = JSON.stringify({ brief, radar });
    const prompt = `Step knowledge-map. Data:
${input}
Return JSON: { "known":[], "unknown":[], "critical":[], "quickToGet":[], "needsIndependentCheck":[] }
Only from already known data, no new facts.`;
    const { data, meta } = await generate(prompt, input, 'light', 'knowledge-map', 0, requestByokKey, requestPreferredModel);
    ok(res, data, meta);
  } catch (e: any) {
    if (e?.code === 'GEMINI_QUOTA') return fail(res, 429, e.message, e.code);
    if (e?.code === 'GEMINI_RATE_LIMIT') return fail(res, 429, e.message, e.code, e.details);
    if (e?.code === 'GEMINI_UNAVAILABLE') return fail(res, 503, e.message, e.code, e.details);
    fail(res, 500, e.message || 'knowledge-map error');
  }
});

// ROB-01: structured answers (expand, redteam-pair) are checked for shape. A wrong shape gets ONE retry on the
// reserve model, inside the request's model-call budget (MAX_MODEL_CALLS). Returns the issues that remain, if any.
function sumMeta(a: any, b: any) {
  const sum = (x?: number, y?: number) => (x === undefined && y === undefined ? undefined : (x || 0) + (y || 0));
  const inT = sum(a.inputTokens, b.inputTokens), outT = sum(a.outputTokens, b.outputTokens), cachedT = sum(a.cachedTokens, b.cachedTokens);
  return { ...b, calls: a.calls + b.calls, promptChars: a.promptChars + b.promptChars, durationMs: a.durationMs + b.durationMs,
    ...(inT !== undefined ? { inputTokens: inT } : {}), ...(outT !== undefined ? { outputTokens: outT } : {}), ...(cachedT !== undefined ? { cachedTokens: cachedT } : {}) };
}
async function generateChecked(
  prompt: string, input: string, stage: string, check: (data: any) => string[], byokKey?: string, preferredModel?: string,
): Promise<{ data: any; meta: any; issues: string[] }> {
  const budget = { used: 0, startedAt: Date.now() };
  const first = await generate(prompt, input, 'strong', stage, 0, byokKey, preferredModel, budget);
  let issues = check(first.data);
  if (!issues.length) return { data: first.data, meta: first.meta, issues };
  console.warn(JSON.stringify({ type: 'shape_retry', stage, issues: issues.join('; ').slice(0, 160) }));
  try {
    const retry = await generate(`${prompt}\n\nSHAPE CHECK FAILED on the previous answer: ${issues.join('; ')}. Return the JSON again with the required shape.`,
      input, 'strong', `${stage}-retry`, host.strongModelCount > 1 ? 1 : 0, byokKey, preferredModel, budget);
    const ri = check(retry.data);
    return { data: retry.data, meta: sumMeta(first.meta, retry.meta), issues: ri };
  } catch (e: any) {
    if (e?.code === 'GEMINI_QUOTA') throw e;
    console.error(`[${stage}-retry] failed:`, e?.message || e);
    return { data: first.data, meta: first.meta, issues };
  }
}

// --- POST /api/expand ---
// One model call produces the knowledge map and the formal 3–5 option expansion.
app.post('/api/expand', async (req, res) => {
  try {
    const requestByokKey = byokFromRequest(req);
    const requestPreferredModel = preferredModelFromRequest(req);
    if (!aiGate(req, res)) return;
    if (!guardExpertRequest('expand', req, res)) return;
    const { brief, radar, myOptions } = req.body || {};
    if (!brief?.decision) return fail(res, 400, 'No decision text', 'PRECONDITION');
    if (!radar) return fail(res, 400, 'Radar not confirmed', 'PRECONDITION');
    const input = JSON.stringify({ brief, radar, myOptions });
    const prompt = `Step expand. First make a concise knowledge map from the confirmed radar, then expand the decision space.
Return JSON: {
  "knowledgeMap": { "known":[], "unknown":[], "critical":[], "quickToGet":[], "needsIndependentCheck":[] },
  "options": [ {
    "id","title","description","kind":"HYBRID_OR_PILOT"|"REVERSIBLE_STEP"|"GET_FACT_FIRST"|"OTHER",
    "keyAssumption","exitCost","cheapestTest","door":"ONE_WAY"|"TWO_WAY","linkedUnknownIds":[]
  } ]
}
Add options only when they materially improve the decision space beyond the user's apparent framing. The number depends on genuinely useful distinctions: do not invent options or force HYBRID_OR_PILOT, REVERSIBLE_STEP or GET_FACT_FIRST categories merely to meet a quota.
Each option must change the shape of the decision (timing, sequence, a temporary test, a reversible commitment, splitting the decision, scale or scope, changing conditions instead of choosing another object, reaching the goal another way, reframing the goal, keeping several futures open, or first obtaining the deciding fact). Another item on the same axis as the user's options does not count. Every option must be a concrete action this user could really take, derived only from their own facts; in "description" say what it changes in the original dilemma. Count the exit cost honestly: a pilot that costs almost as much as the full step is not a pilot. No ranking, recommendation, winner, score, or invented facts/numbers.
The radar's "unknowns" may contain the user's own answers (field "answer", with status USER_CONFIRMED) or "I don't know" marks (USER_UNKNOWN). Treat each user answer as a confirmed fact from the user: use it in the knowledge map under "known", shape the options around it, and never re-ask or contradict it. Treat USER_UNKNOWN items as genuinely unknown (keep them under "unknown" and prefer GET_FACT_FIRST options for them). Do not invent answers the user did not give.
LANGUAGE: ${/[\u0400-\u04FF]/.test(input) ? 'The user writes in Russian. Write EVERY human-readable string (knowledgeMap items, option title, description, keyAssumption, exitCost, cheapestTest) in Russian.' : "Write every human-readable string in the language of the user's input."} Keep JSON keys and enum values (kind, door) exactly as specified. keyAssumption, exitCost and cheapestTest must each be one short, concrete sentence, never a single word like Low or Zero.
SPECIFICITY: Every option must be about THIS user's actual situation (use the concrete subject, facts, assumptions and answers from the input). Never output generic placeholder options such as "Deconstruct the binary", "Third way" or "Choose between A and B" unless the user actually named alternatives A and B. If the user named no alternatives, build options from the problem itself and from the user's own answers.
INPUT (JSON):
${input}`;
    const { data: out, meta, issues } = await generateChecked(prompt, input, 'expand', (d: any) => {
      const opts = Array.isArray(d?.options) ? d.options : [];
      const found: string[] = [];
      if (opts.length < 3 || opts.length > 5) found.push(`Expected 3–5 options, got ${opts.length}`);
      const kinds = new Set(opts.map((o: any) => o?.kind));
      for (const k of ['HYBRID_OR_PILOT', 'REVERSIBLE_STEP', 'GET_FACT_FIRST']) if (!kinds.has(k)) found.push(`Missing required kind: ${k}`);
      return found;
    }, requestByokKey, requestPreferredModel);
    if (issues.length) return fail(res, 500, issues[0], 'SCHEMA');
    ok(res, out, meta);
  } catch (e: any) {
    if (e?.code === 'GEMINI_QUOTA') return fail(res, 429, e.message, e.code);
    if (e?.code === 'GEMINI_RATE_LIMIT') return fail(res, 429, e.message, e.code, e.details);
    if (e?.code === 'GEMINI_UNAVAILABLE') return fail(res, 503, e.message, e.code, e.details);
    fail(res, 500, e.message || 'expand error');
  }
});

// --- POST /api/redteam-pair ---
// Attack two substantive options in one model call, symmetrically.
app.post('/api/redteam-pair', async (req, res) => {
  try {
    const requestByokKey = byokFromRequest(req);
    const requestPreferredModel = preferredModelFromRequest(req);
    if (!aiGate(req, res)) return;
    const { brief, firstOption, secondOption, radar, knowledgeMap } = req.body || {};
    if (!firstOption?.id || !secondOption?.id) return fail(res, 400, 'Two options are required', 'PRECONDITION');
    const input = JSON.stringify({ brief, firstOption, secondOption, radar, knowledgeMap });
    const prompt = `Step attack. Challenge both options symmetrically: first the option the user leans toward (the first option if no leaning is visible), then the opposite one, with the same depth.
Return JSON: { "rounds": [
  { "role":"PREFERRED", "targetOptionId":"...", "objections":[{"id","argument","hiddenAssumption","failureMode","whatMustBeTrueForCritiqueToBeWeak","verifiability":"TESTABLE"|"SPECULATION"}] },
  { "role":"OPPOSITE", "targetOptionId":"...", "objections":[{"id","argument","hiddenAssumption","failureMode","whatMustBeTrueForCritiqueToBeWeak","verifiability":"TESTABLE"|"SPECULATION"}] }
] }
Include the strongest material objections supported by this user's facts. The number may differ by option; do not pad either side to meet a quota. Generic objections that fit any plan are not allowed. Mark an objection TESTABLE only if a specific observation could confirm or refute it. Do not soften critique, do not favor either option. No invented facts or numbers.
INPUT (JSON):
${input}`;
    const { data, meta, issues } = await generateChecked(prompt, input, 'redteam-pair', (d: any) =>
      (Array.isArray(d?.rounds) && d.rounds.length === 2 ? [] : ['Expected two red-team rounds']), requestByokKey, requestPreferredModel);
    if (issues.length) return fail(res, 500, issues[0], 'SCHEMA');
    const rounds = data.rounds;
    ok(res, { rounds }, meta);
  } catch (e: any) {
    if (e?.code === 'GEMINI_QUOTA') return fail(res, 429, e.message, e.code);
    if (e?.code === 'GEMINI_RATE_LIMIT') return fail(res, 429, e.message, e.code, e.details);
    if (e?.code === 'GEMINI_UNAVAILABLE') return fail(res, 503, e.message, e.code, e.details);
    fail(res, 500, e.message || 'redteam error');
  }
});

// --- POST /api/redteam ---
app.post('/api/redteam', async (req, res) => {
  try {
    const requestByokKey = byokFromRequest(req);
    const requestPreferredModel = preferredModelFromRequest(req);
    if (!aiGate(req, res)) return;
    const { brief, option, role } = req.body || {};
    if (!option?.id) return fail(res, 400, 'No option selected', 'PRECONDITION');
    const input = JSON.stringify({ brief, option, role });
    const prompt = `Step redteam (${role || 'PREFERRED'}). Option:
${input}
Return JSON: { "objections": [ {
  "id","argument","hiddenAssumption","failureMode",
  "whatMustBeTrueForCritiqueToBeWeak",
  "verifiability":"TESTABLE"|"SPECULATION"
} ] }
Include only strong objections tied to this user's facts; no minimum count and no generic objections. Do not soften. No recommendation to choose an option.`;
    const { data, meta } = await generate(prompt, input, 'strong', 'redteam', 0, requestByokKey, requestPreferredModel);
    ok(res, data, meta);
  } catch (e: any) {
    if (e?.code === 'GEMINI_QUOTA') return fail(res, 429, e.message, e.code);
    if (e?.code === 'GEMINI_RATE_LIMIT') return fail(res, 429, e.message, e.code, e.details);
    if (e?.code === 'GEMINI_UNAVAILABLE') return fail(res, 503, e.message, e.code, e.details);
    fail(res, 500, e.message || 'redteam error');
  }
});

// --- POST /api/premortem ---
app.post('/api/premortem', async (req, res) => {
  try {
    const requestByokKey = byokFromRequest(req);
    const requestPreferredModel = preferredModelFromRequest(req);
    if (!aiGate(req, res)) return;
    const { brief, preferredOption, redTeamRounds } = req.body || {};
    if (!redTeamRounds || redTeamRounds.length < 2) {
      return fail(res, 400, 'Need both red team rounds', 'PRECONDITION');
    }
    const unanswered = redTeamRounds.flatMap((r: any) =>
      (r.objections || []).filter((o: any) => !o.response?.verdict || !o.response?.reason)
    );
    if (unanswered.length) {
      return fail(res, 400, 'Every objection needs accepted/rejected + reason', 'PRECONDITION');
    }
    const input = JSON.stringify({ brief, preferredOption, redTeamRounds });
    const prompt = `Step premortem. Data:
${input}
Return JSON: {
  "horizonMonths": <horizon months number 12–24, no invented dates>,
  "causes": [{"text","verifiability":"TESTABLE"|"SPECULATION","verificationAction"}],
  "narrative": "one narrative ≤120 words",
  "whatDistinguishesFromForecast": "...",
  "hypothesisCandidates": [{"id","text","verifiability"}]
}
Horizon 12–24 months (a number in this range is allowed as a method parameter). Imagine the chosen path has failed and work backward. Include plausible causes tied to this user's facts; use only as many as materially useful and do not pad to a quota. Separate what can be tested from speculation. Keep the narrative concise and mark it “Scenario, not a forecast”. Include hypothesis candidates only when they clarify what the decision depends on; the user chooses which 1–3 are critical. No probabilities and no monetary valuation of inaction. Numbers only from user input or the horizon parameter.`;
    const { data, meta } = await generate(prompt, input, 'strong', 'premortem', 0, requestByokKey, requestPreferredModel);
    ok(res, data, meta);
  } catch (e: any) {
    if (e?.code === 'GEMINI_QUOTA') return fail(res, 429, e.message, e.code);
    if (e?.code === 'GEMINI_RATE_LIMIT') return fail(res, 429, e.message, e.code, e.details);
    if (e?.code === 'GEMINI_UNAVAILABLE') return fail(res, 503, e.message, e.code, e.details);
    fail(res, 500, e.message || 'premortem error');
  }
});

// --- POST /api/experiment-draft ---
app.post('/api/experiment-draft', async (req, res) => {
  try {
    const requestByokKey = byokFromRequest(req);
    const requestPreferredModel = preferredModelFromRequest(req);
    if (!aiGate(req, res)) return;
    const { brief, hypotheses } = req.body || {};
    const selected = (hypotheses || []).filter((h: any) => h.selectedByUser);
    if (selected.length < 1 || selected.length > 3) {
      return fail(res, 400, 'Select 1–3 testable hypotheses', 'PRECONDITION');
    }
    const input = JSON.stringify({ brief, hypotheses: selected });
    const prompt = `Step experiment-draft. Hypotheses:
${input}
Return JSON: { "drafts": [ {
  "hypothesisId","whyCritical","test","metric","deadlineWords",
  "threshold_questions":["..."],
  "intermediateOutcomeQuestion":"what will you do if the result lands between the success and stop thresholds?",
  "whoCountsQuestion":"which participants, customers or observations count and which do not (define before the test, e.g. exclude the close circle)",
  "decisionAfterEachOutcome":{"success":"...","failure":"...","inBetween":"..."},
  "killCriteriaQuestions":["measurable stop condition the user must set before starting, and what to do next after stopping"],
  "costOfErrorAndReversibility":"how costly and how reversible this test is",
  "validity_threats":[{"threat","protection"}],
  "reviewPointQuestions":["what will be compared with the forecast at 30, 90, 180 days"],
  "shareWithThirdParty":"one sentence: give a copy of thresholds and stop conditions to a trusted person before the test starts",
  "ifSuccessHint","ifFailureHint"
} ] }
Prefer the test with the highest value of information at the lowest cost and risk. The test must be able to change the decision. No numeric thresholds: the human sets thresholds and records their own forecast and confidence. Everything derived from this user's own facts.`;
    const { data, meta } = await generate(prompt, input, 'strong', 'experiment-draft', 0, requestByokKey, requestPreferredModel);
    // Ensure no numeric thresholds in schema sense
    ok(res, data, meta);
  } catch (e: any) {
    if (e?.code === 'GEMINI_QUOTA') return fail(res, 429, e.message, e.code);
    if (e?.code === 'GEMINI_RATE_LIMIT') return fail(res, 429, e.message, e.code, e.details);
    if (e?.code === 'GEMINI_UNAVAILABLE') return fail(res, 503, e.message, e.code, e.details);
    fail(res, 500, e.message || 'experiment-draft error');
  }
});

// --- POST /api/forecast-wording ---
app.post('/api/forecast-wording', async (req, res) => {
  try {
    const requestByokKey = byokFromRequest(req);
    const requestPreferredModel = preferredModelFromRequest(req);
    if (!aiGate(req, res)) return;
    const { experiment } = req.body || {};
    if (!experiment) return fail(res, 400, 'No experiment card', 'PRECONDITION');
    const input = JSON.stringify(experiment);
    const prompt = `Step forecast-wording. Card:
${input}
Return JSON: { "wordings": { "30": "...", "90": "...", "180": "..." } }
Only observable criteria: what exactly will count as having come true, and by which observation. No percentages or confidence: the human records their own probability and confidence. If there are no grounds for a criterion at some horizon, say so instead of inventing one.`;
    const { data, meta } = await generate(prompt, input, 'light', 'forecast-wording', 0, requestByokKey, requestPreferredModel);
    ok(res, data, meta);
  } catch (e: any) {
    if (e?.code === 'GEMINI_QUOTA') return fail(res, 429, e.message, e.code);
    if (e?.code === 'GEMINI_RATE_LIMIT') return fail(res, 429, e.message, e.code, e.details);
    if (e?.code === 'GEMINI_UNAVAILABLE') return fail(res, 503, e.message, e.code, e.details);
    fail(res, 500, e.message || 'forecast-wording error');
  }
});

// S-5: format problems of a synthesis answer (empty list = fine). Word count is skipped for CJK text (no spaces).
// --- POST /api/synthesis ---
app.post('/api/synthesis', async (req, res) => {
  try {
    const requestByokKey = byokFromRequest(req);
    const requestPreferredModel = preferredModelFromRequest(req);
    if (!aiGate(req, res)) return;
    if (!guardExpertRequest('synthesis', req, res)) return;
    const { attachments: _files, ...body } = req.body || {};   // files go in their own block, not into the JSON input
    const input = JSON.stringify(body);
    const prompt = `Step synthesis. Full decision context:
${input}
Return JSON: {
  "paragraphs": ["..."],
  "derived_numbers": [{"value": <number>,"formula":"arithmetic expression using only operands from input","operands":[<from input>]}],
  "open_gaps": [],
  "needs_external_check": []
}
Provide a concise synthesis covering, when material: what is known and unknown; which facts or test results could change the decision; useful next steps and conditional branches; external verification needs and main risks. Use as many paragraphs as the context warrants; do not pad to a fixed word or paragraph count.
Do not choose for the user: one conditional path, not a verdict “choose X”. The user takes and records the decision. Numbers only from input or in derived_numbers with an arithmetic formula that exactly reproduces the value. No “best”, “optimal”, or probabilities.`;
    const { data, meta } = await generate(prompt, input, 'strong', 'synthesis', 0, requestByokKey, requestPreferredModel);
    ok(res, data, meta);
  } catch (e: any) {
    if (e?.code === 'GEMINI_QUOTA') return fail(res, 429, e.message, e.code);
    if (e?.code === 'GEMINI_RATE_LIMIT') return fail(res, 429, e.message, e.code, e.details);
    if (e?.code === 'GEMINI_UNAVAILABLE') return fail(res, 503, e.message, e.code, e.details);
    fail(res, 500, e.message || 'synthesis error');
  }
});

// --- POST /api/review ---
app.post('/api/review', async (req, res) => {
  try {
    const requestByokKey = byokFromRequest(req);
    const requestPreferredModel = preferredModelFromRequest(req);
    if (!aiGate(req, res)) return;
    const { journalEntry, brief } = req.body || {};
    const input = JSON.stringify({ journalEntry, brief });
    const prompt = `Step review. Journal entry:
${input}
Return JSON: { "questions": [{"area":"DATA"|"ASSUMPTION"|"REASONING"|"EXECUTION"|"LUCK","question":"..."}] }
Questions only, no diagnosis and no changing the forecast. Include only questions that materially help review this entry and tie each to its own forecast or facts. Do not force every area or a chance question; include LUCK only when outcome variability is genuinely relevant.`;
    const { data, meta } = await generate(prompt, input, 'light', 'review', 0, requestByokKey, requestPreferredModel);
    ok(res, data, meta);
  } catch (e: any) {
    if (e?.code === 'GEMINI_QUOTA') return fail(res, 429, e.message, e.code);
    if (e?.code === 'GEMINI_RATE_LIMIT') return fail(res, 429, e.message, e.code, e.details);
    if (e?.code === 'GEMINI_UNAVAILABLE') return fail(res, 503, e.message, e.code, e.details);
    fail(res, 500, e.message || 'review error');
  }
});

// --- Document quick edits (Package C) ---
app.post('/api/revise-document', async (req, res) => {
  try {
    const requestByokKey = byokFromRequest(req);
    const requestPreferredModel = preferredModelFromRequest(req);
    if (!aiGate(req, res)) return;
    const action = String(req.body?.action || '');
    const section = String(req.body?.section || '').trim();
    const current = sanitizeDocument(req.body?.document);
    if (!current) return fail(res, 400, 'There is nothing to edit.', 'EMPTY_DOCUMENT');
    if (!['shorter', 'table', 'remove-section'].includes(action)) return fail(res, 400, 'Unknown document edit.', 'BAD_FORMAT');
    if (action === 'remove-section' && !section) return fail(res, 400, 'Choose a section first.', 'PRECONDITION');

    const actionText = action === 'shorter'
      ? 'Make the document shorter while preserving its meaning, important facts and structure.'
      : action === 'table'
        ? 'Add one useful table to the document. Convert existing information into a compact table when appropriate; do not invent facts, numbers or sources.'
        : `Remove the section whose heading is exactly "${section}" and its content until the next heading of the same or higher level.`;
    const prompt = `You are editing an existing document for BiForge. Perform exactly one requested edit and return only JSON with one field: document. Do not invent facts, figures, sources or claims. Preserve the document language, title and useful content unless the requested edit requires a change.

REQUESTED EDIT: ${actionText}

CURRENT DOCUMENT:
${JSON.stringify(current)}

OUTPUT SHAPE:
{"document":{"title":"...","fileName":"...","blocks":[{"type":"heading","text":"..."},{"type":"paragraph","text":"..."},{"type":"bullets","items":["..."]},{"type":"numbered","items":["..."]},{"type":"table","headers":["..."],"rows":[["..."]]}]}}`;
    const input = `${current.title}\n${current.blocks.map((b: any) => b.type === 'table' ? `${b.headers.join(' | ')}\n${b.rows.map((r: string[]) => r.join(' | ')).join('\n')}` : b.type === 'bullets' || b.type === 'numbered' ? b.items.join('\n') : b.text).join('\n')}`;
    const out = await generate(prompt, input, 'strong', 'revise-document', 0, requestByokKey, requestPreferredModel);
    const document = sanitizeDocument((out.data as any)?.document);
    if (!document) return fail(res, 502, 'The AI returned an empty document.', 'EMPTY_DOCUMENT');
    ok(res, { document }, out.meta);
  } catch (e: any) {
    if (e?.code === 'GEMINI_QUOTA') return fail(res, 429, e.message, e.code);
    if (e?.code === 'GEMINI_RATE_LIMIT') return fail(res, 429, e.message, e.code, e.details);
    if (e?.code === 'GEMINI_UNAVAILABLE') return fail(res, 503, e.message, e.code, e.details);
    fail(res, 500, e?.message || 'Document edit failed.', e?.code || 'ATTACH_FAILED');
  }
});
}
