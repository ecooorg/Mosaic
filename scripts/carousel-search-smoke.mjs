#!/usr/bin/env node
/** Opt-in live smoke for independent web search providers and Jina Reader. Emits metadata only. */
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const today = new Date().toISOString().slice(0, 10);
const query = 'latest stable Node.js release';
const samples = [];

async function main() {
  const { fetchSerperDigestMulti, jinaReaderBase, jinaHeaders, isPublicFetchTarget, weatherEvidenceAsResult } = await import(
    pathToFileURL(path.join(root, 'server/webSearch.ts')).href
  );
  const { parseSearchCarousel } = await import(pathToFileURL(path.join(root, 'server/searchCarousel.ts')).href);
  const { isWeatherConnectorEnabled } = await import(pathToFileURL(path.join(root, 'server/weatherConnector.ts')).href);
  const carousel = parseSearchCarousel(process.env);
  let jinaTarget = '';

  const record = (provider, configured, status, latencyMs, resultCount, extra = {}) => {
    samples.push({ provider, configured, status, latencyMs, resultCount, ...extra });
  };

  const serperKey = String(process.env.SERPER_API_KEY || '').trim();
  if (serperKey) {
    const started = Date.now();
    try {
      const result = await fetchSerperDigestMulti({
        apiKey: serperKey, userText: query, englishQuery: query, today,
        timeoutMs: 12_000, fetchPages: false, maxPages: 1,
        country: process.env.WEB_SEARCH_DEFAULT_COUNTRY || undefined,
      });
      record('serper', true, result.status, Date.now() - started, result.sources.length, {
        queryCount: result.queries.length, reason: result.reason || null,
      });
      jinaTarget ||= result.sources[0]?.url || '';
    } catch (error) {
      record('serper', true, 'failed', Date.now() - started, 0, { error: String(error?.message || error).slice(0, 120) });
    }
  } else record('serper', false, 'NOT_CONFIGURED', 0, 0);

  const braveKey = String(process.env.BRAVE_SEARCH_API_KEY || '').trim();
  if (braveKey) {
    const started = Date.now();
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12_000);
      let response;
      try {
        const url = new URL('https://api.search.brave.com/res/v1/web/search');
        url.searchParams.set('q', query);
        url.searchParams.set('count', '8');
        if (process.env.WEB_SEARCH_DEFAULT_COUNTRY) url.searchParams.set('country', process.env.WEB_SEARCH_DEFAULT_COUNTRY);
        response = await fetch(url, { headers: { 'X-Subscription-Token': braveKey, Accept: 'application/json' }, signal: controller.signal });
      } finally { clearTimeout(timer); }
      const data = response.ok ? await response.json() : null;
      const results = (data?.web?.results || []).slice(0, 8);
      record('brave', true, response.ok && results.length ? 'used' : 'failed', Date.now() - started, results.length, { httpStatus: response.status });
      jinaTarget ||= results[0]?.url || '';
    } catch (error) {
      record('brave', true, 'failed', Date.now() - started, 0, { error: String(error?.name === 'AbortError' ? 'TIMEOUT_12000MS' : error?.message || error).slice(0, 120) });
    }
  } else record('brave', false, 'NOT_CONFIGURED', 0, 0);

  const tavilyKey = String(process.env.TAVILY_API_KEY || '').trim();
  if (tavilyKey) {
    const started = Date.now();
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12_000);
      let response;
      try {
        response = await fetch('https://api.tavily.com/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ api_key: tavilyKey, query, max_results: 8, search_depth: 'basic', include_answer: false }),
          signal: controller.signal,
        });
      } finally { clearTimeout(timer); }
      const data = response.ok ? await response.json() : null;
      const results = (data?.results || []).slice(0, 8);
      record('tavily', true, response.ok && results.length ? 'used' : 'failed', Date.now() - started, results.length, { httpStatus: response.status });
      jinaTarget ||= results[0]?.url || '';
    } catch (error) {
      record('tavily', true, 'failed', Date.now() - started, 0, { error: String(error?.name === 'AbortError' ? 'TIMEOUT_12000MS' : error?.message || error).slice(0, 120) });
    }
  } else record('tavily', false, 'NOT_CONFIGURED', 0, 0);

  if (jinaTarget && process.env.JINA_READER_BASE_URL !== 'disabled') {
    const started = Date.now();
    let status = 'FAILED', httpStatus = null, bytes = 0, error = null;
    try {
      if (!await isPublicFetchTarget(jinaTarget)) throw new Error('search result URL failed public-target validation');
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6_000);
      try {
        const response = await fetch(`${jinaReaderBase()}${jinaTarget}`, { headers: jinaHeaders(6_000), signal: controller.signal, redirect: 'error' });
        httpStatus = response.status;
        const body = await response.text();
        bytes = Buffer.byteLength(body);
        status = response.ok && bytes >= 40 ? 'used' : 'failed';
      } finally { clearTimeout(timer); }
    } catch (e) { error = String(e?.name === 'AbortError' ? 'TIMEOUT_6000MS' : e?.message || e).slice(0, 160); }
    samples.push({ provider: 'jina_reader', configured: true, status, latencyMs: Date.now() - started, httpStatus, bytes, error });
  } else samples.push({ provider: 'jina_reader', configured: Boolean(process.env.JINA_API_KEY || process.env.JINA_READER_BASE_URL), status: 'SKIPPED_NO_SEARCH_SOURCE' });

  const weatherPlace = String(process.env.CAROUSEL_WEATHER_PLACE || '').trim();
  if (isWeatherConnectorEnabled() && weatherPlace) {
    const started = Date.now();
    const result = await weatherEvidenceAsResult({ place: weatherPlace, country: process.env.WEB_SEARCH_DEFAULT_COUNTRY || undefined }, 8_000);
    samples.push({ provider: 'weather_connector', configured: true, placeProvided: true, status: result?.status || 'no_result',
      latencyMs: Date.now() - started, sourceCount: result?.sources?.length || 0, digestChars: result?.digest?.length || 0, reason: result?.reason || null });
  } else samples.push({ provider: 'weather_connector', configured: isWeatherConnectorEnabled(), status: weatherPlace ? 'SKIPPED_DISABLED' : 'SKIPPED_NO_PLACE' });

  const required = samples.filter((sample) => ['serper', 'brave', 'tavily'].includes(sample.provider) && sample.configured);
  const ok = required.length > 0 && required.some((sample) => ['used', 'used_weak'].includes(sample.status));
  const report = {
    type: 'carousel_search_diagnostic', ok, checkedAt: new Date().toISOString(), query,
    carousel: { order: carousel.order, source: carousel.source, unknown: carousel.unknown,
      serp2Status: carousel.order.includes('serp2') ? 'NOT_IMPLEMENTED_IN_THIS_REPOSITORY' : 'NOT_IN_CHAIN' },
    samples,
    note: 'No response bodies, source URLs, API keys, or user content are included. Gemini Google Search grounding is intentionally not tested.',
  };
  console.log(JSON.stringify(report, null, 2));
  process.exit(ok ? 0 : 1);
}

main().catch((error) => {
  console.error(JSON.stringify({ type: 'carousel_search_diagnostic_error', error: String(error?.message || error).slice(0, 200) }));
  process.exit(1);
});
