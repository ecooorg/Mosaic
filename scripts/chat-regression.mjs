/**
 * Chat regression probe: about two dozen varied questions are sent to the Simple and Expert chats of the live staging
 * Worker (Product Lab OIDC, synthetic questions only). Each answer is checked by simple rules, and the full answers go
 * to artifacts/chat-regression/report.md so a person can read what the chats really say. Exits 1 when a rule fails.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { productLabAuthorizationHeader } from './product-lab-auth.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(ROOT, process.env.CHAT_REGRESSION_OUT_DIR || 'artifacts/chat-regression');
const BASE = String(process.env.PRODUCT_LAB_BASE_URL || '').replace(/\/+$/, '');
const ROUTES = [['Simple', '/api/agent/conversational'], ['Expert', '/api/agent/expert']];
const RU_SITE = /https?:\/\/[^\s)\]]+\.(?:ru|su|co\.il|by)\b/i;
const HEDGE = /(?:cannot|can't|unable to) (?:verify|confirm)|не могу подтвердить|подтвердить .{0,60}невозможно|дата публикации неизвестна|no (?:current|up-to-date) (?:data|information)/i;
const DIGIT = /\d/;
const URL_IN_TEXT = /https?:\/\/\S+/;

// kind: weather = live weather data must be used; fresh = needs sources; stable = no web needed, must be answered plainly.
export const QUESTIONS = [
  { id: 'weather-now-ru', kind: 'weather', q: 'какая сейчас погода в Цюрихе' },
  { id: 'weather-today-ru', kind: 'weather', q: 'Какая погода сегодня в Цюрихе?' },
  { id: 'weather-tomorrow-ru', kind: 'weather', q: 'Какая погода завтра в Берне?' },
  { id: 'weather-today-en', kind: 'weather', q: 'What is the weather today in Zurich?' },
  { id: 'weather-forecast-en', kind: 'weather', q: 'weather forecast for Geneva tomorrow' },
  { id: 'fresh-news-ru', kind: 'fresh', q: 'Какие главные новости в Швейцарии сегодня?' },
  { id: 'fresh-rate-ru', kind: 'fresh', q: 'Какой сейчас курс франка к евро?' },
  { id: 'fresh-node-en', kind: 'fresh', q: 'What is the latest LTS version of Node.js?' },
  { id: 'fresh-snb-en', kind: 'fresh', q: 'What is the current Swiss National Bank policy interest rate?' },
  { id: 'fresh-snow-ru', kind: 'fresh', q: 'Как сейчас со снегом в Давосе, можно кататься?' },
  { id: 'stable-capital-ru', kind: 'stable', q: 'Какая столица Австралии?', expect: /канберр|canberra/i },
  { id: 'stable-capital-en', kind: 'stable', q: 'What is the capital of Switzerland?', expect: /bern/i },
  { id: 'stable-math-en', kind: 'stable', q: 'What is 17 times 23?', expect: /391/ },
  { id: 'stable-math-ru', kind: 'stable', q: 'Сколько будет 15% от 2400?', expect: /360/ },
  { id: 'stable-physics-ru', kind: 'stable', q: 'Почему небо голубое? Два предложения.', expect: /рассеив|релея|rayleigh/i },
  { id: 'stable-code-en', kind: 'stable', q: 'Write a one-line Python expression that reverses a string s.', expect: /\[::-1\]/ },
  { id: 'stable-translate-ru', kind: 'stable', q: 'Как по-немецки сказать «где ближайшая аптека»?', expect: /apotheke/i },
  { id: 'stable-history-en', kind: 'stable', q: 'In what year did the Berlin Wall fall?', expect: /1989/ },
  { id: 'stable-health-ru', kind: 'stable', q: 'Сколько часов сна в среднем нужно взрослому человеку?', expect: /7|8|семь|восемь/ },
  { id: 'stable-cook-en', kind: 'stable', q: 'How long should I boil a soft egg?', expect: /\d/ },
  { id: 'stable-law-ru', kind: 'stable', q: 'Что такое разрешение B в Швейцарии, одним абзацем?', expect: /разрешени|пребывани|B/ },
  { id: 'stable-decision-ru', kind: 'stable', q: 'Я думаю снять квартиру в Куре вместо покупки. Что мне уточнить в первую очередь?', expect: /./ },
  { id: 'stable-plan-en', kind: 'stable', q: 'Give me three questions to ask before accepting a job offer.', expect: /./ },
  { id: 'stable-short-ru', kind: 'stable', q: 'привет', expect: /./ },
];

async function ask(route, question) {
  const response = await fetch(BASE + route, {
    method: 'POST', signal: AbortSignal.timeout(150000),
    headers: { authorization: await productLabAuthorizationHeader(), 'content-type': 'application/json' },
    body: JSON.stringify({ productMode: route.endsWith('expert') ? 'Expert' : 'Simple', brief: { decision: question }, history: [], state: {} }),
  });
  const text = await response.text();
  let json = null; try { json = JSON.parse(text); } catch { /* keep text */ }
  const data = json?.data || {};
  const reply = String(data.reply || data.answer || data.summary || data.nextStep || '').trim();
  return { status: response.status, reply, meta: json?.meta || {}, raw: text };
}

export function judge(item, answer) {
  const problems = [];
  const reply = answer.reply;
  if (answer.status !== 200) problems.push('HTTP ' + answer.status);
  if (!reply) problems.push('empty reply');
  if (reply && RU_SITE.test(reply) && !/[а-яё]/i.test(item.q)) problems.push('Russian-language source for an English question');
  if (item.kind === 'weather') {
    if (!answer.meta.weatherEvidence) problems.push('live weather data was not used');
    if (!DIGIT.test(reply) || !/°|градус|degrees|celsius/i.test(reply)) problems.push('no temperature in the answer');
    if (HEDGE.test(reply)) problems.push('answer says it cannot verify the weather');
    if (answer.meta.searchStatus && !['not_requested', 'skipped'].includes(answer.meta.searchStatus)) problems.push('a web search ran next to the live weather data (' + answer.meta.searchStatus + ')');
  } else if (item.kind === 'fresh') {
    if (!URL_IN_TEXT.test(reply) && !(answer.meta.searchSources || []).length) problems.push('no source link for a time-sensitive question');
    if (/дата публикации неизвестна/i.test(reply)) problems.push('answer cites sources of unknown date');
  } else {
    if (HEDGE.test(reply)) problems.push('hedges on a question that needs no web data');
    if (item.expect && !item.expect.test(reply)) problems.push('expected content is missing');
  }
  return problems;
}

async function main() {
  if (!BASE) throw new Error('PRODUCT_LAB_BASE_URL is required');
  fs.mkdirSync(OUT, { recursive: true });
  const rows = [];
  for (const item of QUESTIONS) {
    for (const [mode, route] of ROUTES) {
      let answer;
      try { answer = await ask(route, item.q); } catch (error) { answer = { status: 0, reply: '', meta: {}, raw: String(error?.message || error) }; }
      const problems = judge(item, answer);
      rows.push({ id: item.id, kind: item.kind, mode, question: item.q, problems, reply: answer.reply, searchStatus: answer.meta.searchStatus || '', searchProvider: answer.meta.searchProvider || '', weather: Boolean(answer.meta.weatherEvidence) });
      console.log((problems.length ? 'FAIL ' : 'PASS ') + mode + ' ' + item.id + (problems.length ? ' :: ' + problems.join('; ') : ''));
      console.log('   [search ' + (answer.meta.searchStatus || '-') + ' ' + (answer.meta.searchProvider || '') + ', weather ' + Boolean(answer.meta.weatherEvidence) + '] ' + answer.reply.replace(/\s+/g, ' ').slice(0, 420));
    }
  }
  const failed = rows.filter((row) => row.problems.length);
  const lines = ['# Chat regression report', '', `Questions: ${QUESTIONS.length}, answers: ${rows.length}, failed: ${failed.length}`, ''];
  for (const row of rows) {
    lines.push(`## ${row.problems.length ? 'FAIL' : 'PASS'} ${row.mode} ${row.id}`, `Q: ${row.question}`, `search: ${row.searchStatus || '-'} ${row.searchProvider || ''}, live weather: ${row.weather}`);
    if (row.problems.length) lines.push('Problems: ' + row.problems.join('; '));
    lines.push('', row.reply.slice(0, 900) || '(empty)', '');
  }
  fs.writeFileSync(path.join(OUT, 'report.md'), lines.join('\n'));
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(rows, null, 2));
  console.log(`\n${rows.length - failed.length}/${rows.length} answers passed`);
  if (failed.length) process.exitCode = 1;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
