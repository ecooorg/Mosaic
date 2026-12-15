import { invalidateLocalityArchiveCache, readLocalityArchiveStatus, searchAllLocalitiesArchive, searchLocalityArchive } from './locality-archive.ts';
import { runArchivePropertyProcessingCycle, runArchiveSearchCycle } from './archive-collector.ts';
import type { Express } from 'express';
import { randomUUID } from 'node:crypto';
import { timingSafeEqual } from 'node:crypto';
import { readImmoGRBatchProgress, startOrResumeImmoGRBatch } from './batch-processing.ts';
import { getPool } from '../database.ts';
import { recordApplicationLog } from '../projectDiagnostics.ts';
import { IMMOGR_LOCALITIES, isImmoGRGroupMode, localitiesForMode } from './localities.ts';
import { persistImmoGRRun, persistImmoGRRunToGitHub, readLatestImmoGRRun, readLatestImmoGRRunFromGitHub } from './run-diagnostics.ts';
type ImmoGRDependencies = { appAuthEnabled?: boolean; authenticated?: (req: any) => boolean };
type ManualSource = { id: string; name: string; category: string; ownerSignal?: string; homepageUrl?: string; searchUrlTemplates?: string[]; searchUrlTemplatesByLocality?: Record<string,string[]>; discoveryDefault?: boolean; manualReview?: Record<string, unknown> };
const sourceRegistry = { sources: [] as ManualSource[] }; // Legacy source registry is intentionally not loaded by the active search runtime.
const validOwnerClasses = new Set(['private_owner', 'agency', 'management_company', 'tour_operator', 'intermediary', 'unknown']);
const validPricePeriods = new Set(['month', 'week', 'night', 'season', 'unknown']);
const validPropertyTypes = new Set(['apartment', 'house', 'chalet', 'room', 'other', 'unknown']);
const validAccessOutcomes = new Set(['reviewed', 'in_progress', 'request_failed', 'no_relevant_inventory']);
/** Owner-scoped standalone registered-source retrieval and isolated research routes. */
export function registerImmoGRRoutes(app: Express, dependencies: ImmoGRDependencies = {}): void {
  const requireOwner = (req: any, res: any): boolean => {
    if (!dependencies.appAuthEnabled || !dependencies.authenticated?.(req)) {
      res.status(401).json({ success: false, error: 'Personal ImmoGR notebook requires application authentication', code: 'UNAUTHORIZED' });
      return false;
    }
    return true;
  };
  console.info('[ImmoGR] locality archive routes ready', { localityCount: IMMOGR_LOCALITIES.length, externalSearchProviders: false });

  if (process.env.NODE_ENV === 'production' && process.env.IMMOGR_BATCH_AUTOSTART === 'true') {
    const batchAutoStartTimer = setTimeout(() => {
      void startOrResumeImmoGRBatch().then(result => {
        console.info('[ImmoGRDiagnostics]', JSON.stringify({ schemaVersion: 1, module: 'property-card-batch', event: 'startup_batch_resume', started: result.started, runId: result.progress.runId, completed: result.progress.completedLocalities.length, total: result.progress.totalLocalities }));
      }).catch(error => console.error('[ImmoGRBatch] startup resume failed', String((error as Error)?.message || error).slice(0, 180)));
    }, 120_000);
    batchAutoStartTimer.unref?.();
  }

  // Scheduled source collection and property extraction are independent GitHub Actions workflows.
  // Render KeepAlive is liveness-only and must never dispatch or execute archive writers.


  const retiredForegroundPaths = [
    /^\/api\/immogr\/localities$/,
    /^\/api\/immogr\/sources$/,
    /^\/api\/immogr\/manual-reviews$/,
    /^\/api\/immogr\/runs(?:\/|$)/,
    /^\/api\/immogr\/listings$/,
    /^\/api\/immogr\/source-scorecard$/,
    /^\/api\/immogr\/analyze-url$/,
    /^\/api\/immogr\/analyze-local-page$/,
    /^\/api\/immogr\/discovery$/,
    /^\/api\/immogr\/pilot$/,
  ];
  app.use((req, res, next) => {
    if (!retiredForegroundPaths.some((pattern) => pattern.test(req.path))) return next();
    if (!requireOwner(req, res)) return;
    return res.status(410).json({ success: false, code: 'LEGACY_IMMOGR_DISABLED', error: 'This legacy ImmoGR endpoint is retired. The only active search is the standalone registered-source benchmark.' });
  });


  app.get('/api/immogr/localities', (req, res) => {
    const rawMode = String(req.query.groupMode || 'both');
    const groupMode = isImmoGRGroupMode(rawMode) ? rawMode : 'both';
    const localities = localitiesForMode(groupMode);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.json({ localities, count: localities.length, groupMode, groups: { group1: 22, group2: 22 }, scope: 'owner_defined_localities_only' });
  });

  app.get('/api/immogr/sources', (req, res) => { if (!requireOwner(req, res)) return; return res.status(410).json({ error: 'The legacy source registry is not used by the standalone source-first search.' }); });

  app.get('/api/immogr/manual-reviews', async (req, res) => {
    if (!requireOwner(req, res)) return;
    try {
      const sourceId = String(req.query.sourceId || '').trim();
      const pool = await getPool();
      const result = await pool.query(
        'SELECT id, source_id, canonical_url, locality_id, reviewed_at, manual_access_outcome, result_category, page_title, property_type, price_amount, currency, price_period, owner_class, availability, reviewer_notes FROM immogr_manual_reviews WHERE ($1 = \'\' OR source_id = $1) ORDER BY reviewed_at DESC LIMIT 100',
        [sourceId],
      );
      return res.json({ reviews: result.rows });
    } catch (error) {
      console.error('[ImmoGR] manual review list unavailable', String((error as Error)?.message || error).slice(0, 180));
      return res.status(503).json({ error: 'ImmoGR manual research database is unavailable. Apply the latest migrations and configure DATABASE_URL.' });
    }
  });

  app.post('/api/immogr/manual-reviews', async (req, res) => {
    if (!requireOwner(req, res)) return;
    const body = req.body || {};
    const sourceId = String(body.sourceId || '').trim();
    const source = sourceRegistry.sources.find((item) => item.id === sourceId);
    const canonicalUrl = String(body.canonicalUrl || '').trim();
    const localityId = String(body.localityId || '').trim();
    const pageTitle = String(body.pageTitle || '').trim();
    const propertyType = String(body.propertyType || 'unknown');
    const priceRaw = body.priceAmount === '' || body.priceAmount == null ? null : Number(body.priceAmount);
    const currency = String(body.currency || 'CHF').trim().toUpperCase();
    const pricePeriod = String(body.pricePeriod || 'unknown');
    const ownerClass = String(body.ownerClass || 'unknown');
    const resultCategory = String(body.resultCategory || 'direct_rental');
    const availability = String(body.availability || '').trim();
    const accessOutcome = String(body.accessOutcome || 'reviewed');
    const notes = String(body.notes || '').trim();
    const allowedLocality = IMMOGR_LOCALITIES.find((item) => item.id === localityId);
    let parsedUrl: URL | null = null;
    try { parsedUrl = new URL(canonicalUrl); } catch { /* validated below */ }
    if (!source || !parsedUrl || !['http:', 'https:'].includes(parsedUrl.protocol) || Boolean(parsedUrl.username || parsedUrl.password) || canonicalUrl.length > 2048 ||
      !allowedLocality || !['direct_rental', 'private_owner_prospect', 'unknown'].includes(resultCategory) || !validOwnerClasses.has(ownerClass) || !validPricePeriods.has(pricePeriod) || !validPropertyTypes.has(propertyType) ||
      !validAccessOutcomes.has(accessOutcome) || (priceRaw !== null && (!Number.isFinite(priceRaw) || priceRaw < 0 || priceRaw > 1000000)) ||
      !['CHF', 'EUR'].includes(currency) || pageTitle.length > 300 || availability.length > 500 || notes.length > 5000) {
      return res.status(400).json({ error: 'Invalid manual research record. Check source, HTTPS/HTTP URL, target locality and field values.' });
    }
    try {
      const pool = await getPool();
      const result = await pool.query(
        `INSERT INTO immogr_manual_reviews
          (source_id, canonical_url, locality_id, capture_method, reviewer_id, manual_access_outcome, result_category, page_title, property_type, price_amount, currency, price_period, owner_class, availability, reviewer_notes, source_snapshot)
         VALUES ($1,$2,$3,'manual_user_review','owner',$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb)
         RETURNING id, source_id, canonical_url, locality_id, reviewed_at, manual_access_outcome, result_category`,
        [sourceId, canonicalUrl, localityId, accessOutcome, resultCategory, pageTitle || null, propertyType, priceRaw, currency, pricePeriod, ownerClass, availability || null, notes || null, JSON.stringify({ sourceName: source.name, capturedAt: new Date().toISOString(), evidenceClass: 'human_observed' })],
      );
      return res.status(201).json({ success: true, review: result.rows[0] });
    } catch (error) {
      console.error('[ImmoGR] manual review save failed', String((error as Error)?.message || error).slice(0, 180));
      return res.status(503).json({ error: 'Could not save the manual research record. Check that migration 036_immogr_research_category has been applied and DATABASE_URL is configured.' });
    }
  });


  app.get('/api/immogr/runs', async (req, res) => {
    if (!requireOwner(req, res)) return;
    try {
      const pool = await getPool();
      const result = await pool.query(
        'SELECT id, mode, category, status, counters, started_at, finished_at FROM immogr_runs ORDER BY started_at DESC LIMIT 30',
      );
      return res.json({ runs: result.rows });
    } catch (error) {
      console.error('[ImmoGR] run history unavailable', String((error as Error)?.message || error).slice(0,160));
      return res.status(503).json({ error: 'ImmoGR run history is unavailable. Check database connectivity and migrations.' });
    }
  });

  app.get('/api/immogr/listings', async (req, res) => {
    if (!requireOwner(req, res)) return;
    const category = ['direct_rental','private_owner_prospect'].includes(String(req.query.category)) ? String(req.query.category) : '';
    const localityId = String(req.query.localityId || '').slice(0,80);
    const limit = Math.max(1, Math.min(100, Number.isFinite(Number(req.query.limit)) ? Math.floor(Number(req.query.limit)) : 30));
    try {
      const pool = await getPool();
      const result = await pool.query(
        `SELECT l.id, l.canonical_url AS url, l.category, l.locality_id AS "localityId",
          loc.locality_name AS locality, l.property_type AS "propertyType", l.owner_class AS "ownerClass",
          l.monthly_rent_chf AS "priceAmount", CASE WHEN l.monthly_rent_chf IS NOT NULL THEN 'CHF' ELSE NULL END AS currency,
          l.rooms AS rooms, l.price_period AS "pricePeriod", l.qualification_state AS qualification, l.last_seen_at AS "lastSeenAt",
          l.last_checked_at AS "lastCheckedAt", l.availability_state AS "availabilityState",
          l.listing_title AS title, l.discovery_snippet AS snippet, l.published_at AS "publishedAt",
          l.first_seen_at AS "firstSeenAt", l.discovery_source_id AS "discoverySourceId",
          CASE WHEN l.last_checked_at >= now() - interval '7 days' THEN 'fresh' ELSE 'stale' END AS freshness,
          (SELECT sp.source_id FROM immogr_evidence e JOIN immogr_source_pages sp ON sp.id=e.source_page_id
           WHERE e.listing_id=l.id ORDER BY e.observed_at DESC LIMIT 1) AS "sourceId",
          (SELECT s.operator_name FROM immogr_evidence e JOIN immogr_source_pages sp ON sp.id=e.source_page_id
           JOIN immogr_sources s ON s.id=sp.source_id WHERE e.listing_id=l.id ORDER BY e.observed_at DESC LIMIT 1) AS "sourceName",
          COALESCE(l.listing_title, (SELECT e.quote FROM immogr_evidence e WHERE e.listing_id=l.id AND e.field_name='title' ORDER BY e.observed_at DESC LIMIT 1), l.canonical_url) AS "displayTitle",
          COALESCE((SELECT json_agg(json_build_object('field', evidence.field_name, 'quote', evidence.quote)
            ORDER BY evidence.observed_at DESC) FROM (
              SELECT field_name, quote, observed_at FROM immogr_evidence
              WHERE listing_id=l.id ORDER BY observed_at DESC LIMIT 12
            ) evidence), '[]'::json) AS evidence
         FROM immogr_listings l LEFT JOIN immogr_localities loc ON loc.locality_id=l.locality_id
         WHERE ($1='' OR l.category=$1) AND ($2='' OR l.locality_id=$2) AND l.category='direct_rental' AND l.qualification_state='qualified_candidate' AND l.property_type IN ('apartment','house') AND l.rooms BETWEEN 3.5 AND 5.5 AND l.monthly_rent_chf BETWEEN 0 AND 2000 AND l.price_period='month' AND EXISTS (SELECT 1 FROM immogr_localities allowed WHERE allowed.locality_id=l.locality_id AND allowed.canton_code='GR')
           AND EXISTS (
             SELECT 1 FROM immogr_source_pages sp
             WHERE sp.final_url=l.canonical_url AND sp.retrieval_status='retrieved'
               AND sp.metadata->>'pageType'='listing_detail'
               AND (SELECT count(DISTINCT e.field_name) FROM immogr_evidence e
                    WHERE e.listing_id=l.id AND e.source_page_id=sp.id
                      AND e.field_name IN ('rentalOffer','locality','propertyType','rooms','priceAmount','currency','pricePeriod'))=7
           )
         ORDER BY COALESCE(l.published_at,l.first_seen_at) DESC, l.first_seen_at DESC, l.last_seen_at DESC LIMIT $3`,
        [category, localityId, limit],
      );
      return res.json({ listings: result.rows, count: result.rows.length });
    } catch (error) {
      console.error('[ImmoGR] listing search unavailable', String((error as Error)?.message || error).slice(0,160));
      return res.status(503).json({ error: 'ImmoGR saved listings are unavailable. Check database connectivity and migrations.' });
    }
  });

  app.get('/api/immogr/saved-cards', async (req, res) => {
    if (!requireOwner(req, res)) return;
    res.setHeader('Cache-Control', 'no-store');
    const localityId = String(req.query.localityId || '').trim().slice(0, 120);
    try {
      const registry = await searchAllLocalitiesArchive();
      const cards = localityId ? registry.cards.filter((card: any) => card.localityId === localityId) : registry.cards;
      return res.json({ success: true, cards, count: cards.length, storage: 'canonical_residential_property_registry' });
    } catch {
      return res.status(503).json({ success: false, code: 'IMMOGR_SAVED_CARDS_READ_FAILED' });
    }
  });

  app.get('/api/immogr/source-first-diagnostics/latest', async (req, res) => {
    if (!requireOwner(req, res)) return;
    res.setHeader('Cache-Control', 'no-store');
    try { const latest = await readLatestImmoGRRunFromGitHub() || await readLatestImmoGRRun(); if (!latest) return res.status(404).json({ success: false, code: 'NO_IMMOGR_RUN_SAVED' }); return res.json(latest); }
    catch { return res.status(503).json({ success: false, code: 'IMMOGR_DIAGNOSTICS_READ_FAILED' }); }
  });


  app.get('/api/immogr/archive/status', async (req, res) => {
    if (!requireOwner(req, res)) return;
    res.setHeader('Cache-Control', 'no-store');
    const localityId = String(req.query.localityId || 'tschiertschen').trim();
    try { return res.json({ success: true, ...await readLocalityArchiveStatus(localityId) }); }
    catch (error) {
      const code = String((error as Error)?.message || error);
      return res.status(code === 'UNKNOWN_LOCALITY' ? 400 : 503).json({ success: false,
        code: code === 'UNKNOWN_LOCALITY' ? 'UNKNOWN_LOCALITY' : 'IMMOGR_ARCHIVE_READ_FAILED',
        error: code === 'UNKNOWN_LOCALITY' ? 'Unknown locality.' : 'The local GitHub archive could not be read.' });
    }
  });
  const batchToken = process.env.IMMOGR_BATCH_RUN_TOKEN || '';
  const validBatchToken = (req: any): boolean => {
    const supplied = String(req.headers.authorization || '').replace(/^Bearer\\s+/i, '');
    if (!batchToken || supplied.length !== batchToken.length) return false;
    try { return timingSafeEqual(Buffer.from(supplied), Buffer.from(batchToken)); } catch { return false; }
  };
  const batchStatus = async (res: any) => {
    try { const progress = await readImmoGRBatchProgress(); return res.json({ success: true, progress, totalLocalities: IMMOGR_LOCALITIES.length }); }
    catch { return res.status(503).json({ success: false, code: 'IMMOGR_BATCH_PROGRESS_UNAVAILABLE' }); }
  };
  app.get('/api/immogr/process-all/status', async (req, res) => {
    if (!requireOwner(req, res)) return;
    res.setHeader('Cache-Control', 'no-store');
    return batchStatus(res);
  });
  app.post('/api/immogr/process-all', async (req, res) => {
    if (!requireOwner(req, res)) return;
    res.setHeader('Cache-Control', 'no-store');
    try {
      const result = await startOrResumeImmoGRBatch({ restartCompleted: true });
      return res.status(result.started ? 202 : 200).json({ success: true, ...result, totalLocalities: IMMOGR_LOCALITIES.length });
    } catch (error) {
      console.error('[ImmoGRBatch] could not start batch', String((error as Error)?.message || error).slice(0, 180));
      return res.status(503).json({ success: false, code: 'IMMOGR_BATCH_START_FAILED' });
    }
  });
  app.get('/api/immogr/process-all/internal/status', async (req, res) => {
    if (!validBatchToken(req)) return res.status(401).json({ success: false, code: 'UNAUTHORIZED' });
    res.setHeader('Cache-Control', 'no-store');
    return batchStatus(res);
  });
  app.post('/api/immogr/process-all/internal', async (req, res) => {
    if (!validBatchToken(req)) return res.status(401).json({ success: false, code: 'UNAUTHORIZED' });
    res.setHeader('Cache-Control', 'no-store');
    try {
      const result = await startOrResumeImmoGRBatch();
      return res.status(result.started ? 202 : 200).json({ success: true, ...result, totalLocalities: IMMOGR_LOCALITIES.length });
    } catch (error) {
      console.error('[ImmoGRBatch] internal start failed', String((error as Error)?.message || error).slice(0, 180));
      return res.status(503).json({ success: false, code: 'IMMOGR_BATCH_START_FAILED' });
    }
  });

  app.post('/api/immogr/process', async (req, res) => {
    if (!requireOwner(req, res)) return;
    res.setHeader('Cache-Control', 'no-store');
    const localityId = String(req.body?.localityId || '').trim();
    if (!localityId) return res.status(400).json({ success: false, code: 'LOCALITY_REQUIRED', error: 'Select a locality first.' });
    const requestId = randomUUID();
    const startedAt = Date.now();
    console.info('[ImmoGRDiagnostics]', JSON.stringify({ schemaVersion: 1, module: 'property-card-processor', event: 'button_processing_started', requestId, localityId }));
    try {
      const result = await runArchiveSearchCycle(localityId);
      if (!(result.status === 'error' && result.reason === 'UNKNOWN_LOCALITY')) invalidateLocalityArchiveCache(localityId);
      console.info('[ImmoGRDiagnostics]', JSON.stringify({ schemaVersion: 1, module: 'property-card-processor', event: 'button_processing_completed', requestId, localityId, durationMs: Date.now() - startedAt, ...result }));
      if (result.status === 'error' && result.reason === 'UNKNOWN_LOCALITY') {
        return res.status(400).json({ success: false, code: 'UNKNOWN_LOCALITY', error: 'Unknown locality.' });
      }
      if (result.status === 'skipped') {
        return res.status(409).json({ success: false, code: 'IMMOGR_PROCESSOR_BUSY', retryable: true, error: 'Архив сейчас обрабатывается фоновым процессом. Ожидаю освобождения обработчика.', ...result });
      }
      if (result.status === 'blocked' || result.status === 'rate_limited') {
        return res.status(503).json({ success: false, code: 'IMMOGR_PROCESSOR_UNAVAILABLE', error: 'Обработчик архива временно недоступен.', ...result });
      }
      return res.json({ success: true, mode: 'selected_locality_source_discovery_and_extraction', externalSearchProvidersInvoked: true, ...result });
    } catch (error) {
      const code = String((error as Error)?.message || error);
      console.error('[ImmoGRDiagnostics]', JSON.stringify({ schemaVersion: 1, module: 'property-card-processor', event: 'button_processing_failed', requestId, localityId, durationMs: Date.now() - startedAt, errorCode: code.slice(0, 180) }));
      return res.status(503).json({ success: false, code: 'IMMOGR_PROCESSING_FAILED', error: 'Не удалось обработать архив выбранного населённого пункта.' });
    }
  });

  app.post('/api/immogr/search-all', async (req, res) => {
    if (!requireOwner(req, res)) return;
    res.setHeader('Cache-Control', 'no-store');
    const requestId = randomUUID();
    const startedAt = Date.now();
    console.info('[ImmoGRDiagnostics]', JSON.stringify({ schemaVersion: 1, module: 'archive-search', event: 'all_localities_search_started', requestId, localityCount: IMMOGR_LOCALITIES.length }));
    try {
      const result = await searchAllLocalitiesArchive();
      console.info('[ImmoGRDiagnostics]', JSON.stringify({ schemaVersion: 1, module: 'archive-search', event: 'all_localities_search_completed', requestId, durationMs: Date.now() - startedAt, summary: result.summary }));
      return res.json({ success: true, mode: 'github_all_locality_archives', externalSearchProvidersInvoked: false, ...result });
    } catch (error) {
      const code = String((error as Error)?.message || error);
      console.error('[ImmoGRDiagnostics]', JSON.stringify({ schemaVersion: 1, module: 'archive-search', event: 'all_localities_search_failed', requestId, durationMs: Date.now() - startedAt, errorCode: code.slice(0, 180) }));
      return res.status(503).json({ success: false, code: 'IMMOGR_ALL_ARCHIVES_READ_FAILED', error: 'Не удалось загрузить сохранённые карточки всех населённых пунктов.' });
    }
  });

  app.post('/api/immogr/search', async (req, res) => {
    if (!requireOwner(req, res)) return;
    res.setHeader('Cache-Control', 'no-store');
    const localityId = String(req.body?.localityId || 'tschiertschen').trim();
    const query = String(req.body?.query || '').trim().slice(0, 500);
    const requestId = randomUUID();
    const startedAt = Date.now();
    console.info('[ImmoGRDiagnostics]', JSON.stringify({ schemaVersion: 1, module: 'archive-search', event: 'search_started', requestId, localityId, queryLength: query.length }));
    try {
      const result = await searchLocalityArchive(localityId, query);
      const cards = result.cards;
      const combined = { ...result, cards, summary: { ...result.summary, searchMatches: cards.length } };
      console.info('[ImmoGRDiagnostics]', JSON.stringify({ schemaVersion: 1, module: 'archive-search', event: 'search_completed', requestId, localityId, queryLength: query.length, durationMs: Date.now() - startedAt, summary: combined.summary, cardsReturned: cards.length, cardsWithEvidence: cards.filter((card: any) => card.evidence?.length).length, cardsWithOwnerRole: cards.filter((card: any) => card.roles?.some((role: any) => /owner|landlord/i.test(String(role.role || '')))).length, cardsWithPublicContacts: cards.filter((card: any) => card.contacts?.length).length, documentMatchesReturned: result.documentMatches.length }));
      return res.json({ success: true, mode: 'github_locality_archive', externalSearchProvidersInvoked: false, ...combined });
    }
    catch (error) {
      const code = String((error as Error)?.message || error);
      console.error('[ImmoGRDiagnostics]', JSON.stringify({ schemaVersion: 1, module: 'archive-search', event: 'search_failed', requestId, localityId, queryLength: query.length, durationMs: Date.now() - startedAt, errorCode: code.slice(0, 180) }));
      return res.status(code === 'UNKNOWN_LOCALITY' ? 400 : 503).json({ success: false,
        code: code === 'UNKNOWN_LOCALITY' ? 'UNKNOWN_LOCALITY' : 'IMMOGR_ARCHIVE_READ_FAILED',
        error: code === 'UNKNOWN_LOCALITY' ? 'Unknown locality.' : 'The local GitHub archive could not be searched.' });
    }
  });
  app.post('/api/immogr/source-first-benchmark', (req, res) => {
    if (!requireOwner(req, res)) return;
    return res.status(410).json({ success: false, code: 'RETIRED_EXTERNAL_DISCOVERY',
      error: 'External discovery is retired. ImmoGR searches only the checked-in locality archive.' });
  });

  app.get('/api/immogr/source-scorecard', async (req, res) => {
    if (!requireOwner(req, res)) return;
    try {
      const pool = await getPool();
      for (const source of sourceRegistry.sources) {
        let domain = '';
        try { domain = new URL(source.homepageUrl || '').hostname.toLowerCase().replace(/^www\./, ''); } catch {}
        if (domain) await pool.query(
          'INSERT INTO immogr_sources (id,canonical_domain,operator_name,metadata) VALUES ($1,$2,$3,$4::jsonb) ON CONFLICT (id) DO UPDATE SET canonical_domain=EXCLUDED.canonical_domain,operator_name=EXCLUDED.operator_name',
          [source.id, domain, source.name, JSON.stringify({ category: source.category })],
        );
      }
      const result = await pool.query(
        `SELECT s.id AS "sourceId", s.operator_name AS "sourceName", s.canonical_domain AS domain,
          count(sp.id) FILTER (WHERE sp.retrieval_status='retrieved')::int AS retrieved_pages,
          count(sp.id) FILTER (WHERE sp.retrieval_status='failed')::int AS failed_pages,
          count(DISTINCT e.listing_id)::int AS extracted_listings,
          max(sp.observed_at) AS "lastObservedAt"
         FROM immogr_sources s LEFT JOIN immogr_source_pages sp ON sp.source_id=s.id
         LEFT JOIN immogr_evidence e ON e.source_page_id=sp.id
         GROUP BY s.id,s.operator_name,s.canonical_domain ORDER BY extracted_listings DESC,retrieved_pages DESC,s.operator_name`,
      );
      return res.json({ sources: result.rows });
    } catch (error) {
      console.error('[ImmoGR] source scorecard unavailable', String((error as Error)?.message || error).slice(0,160));
      return res.status(503).json({ error: 'ImmoGR source scorecard is unavailable. Check database connectivity and migrations.' });
    }
  });

  app.get('/api/immogr/status', (_req, res) => {
    res.json({ product: 'ImmoGR', stage: 'LOCALITY_HISTORICAL_ARCHIVE', liveDiscoveryEnabled: true,
      liveSearchEnabled: true, externalSearchProvidersEnabled: true, archiveSearchEnabled: true,
      archiveStorage: 'github_repository_data_immogr_archive',
      message: 'The ImmoGR button discovers public rental sources for the selected locality, captures source pages, extracts property cards, and refreshes the GitHub locality archive.' });
  });;


  // Remote URL Context analysis for an owner-selected source page.
  app.post('/api/immogr/analyze-url', (req, res) => { if (!requireOwner(req, res)) return; return res.status(410).json({ success: false, code: 'LEGACY_ANALYSIS_DISABLED', error: 'The old LLM URL-analysis path is retired.' }); });
  app.post('/api/immogr/analyze-local-page', (req, res) => { if (!requireOwner(req, res)) return; return res.status(410).json({ success: false, code: 'LEGACY_ANALYSIS_DISABLED', error: 'The old LLM page-analysis path is retired.' }); });
  app.post('/api/immogr/discovery', (req, res) => { if (!requireOwner(req, res)) return; return res.status(410).json({ success: false, code: 'LEGACY_SEARCH_DISABLED', error: 'The legacy ImmoGR discovery engine is disabled. Use the standalone source-first search.' }); });

  // Legacy source-registry polling and queued discovery continuation are retired.
  // Legacy discovery queue continuation is intentionally disabled. Foreground retrieval
  // now runs only through the standalone source-first route and never resumes old runs.

  app.post('/api/immogr/runs/:runId/ui-snapshot', async (req, res) => {
    if (!requireOwner(req, res)) return;
    const runId = String(req.params.runId || '');
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(runId)) return res.status(400).json({ error: 'Invalid run ID.' });
    const snapshot = req.body?.snapshot;
    if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot) || snapshot.schemaVersion !== 1 || snapshot.runId !== runId || !snapshot.viewport || typeof snapshot.viewport !== 'object' || !snapshot.results || typeof snapshot.results !== 'object' || !Array.isArray(snapshot.results.visibleCards) || snapshot.results.visibleCards.length > 30) return res.status(400).json({ error: 'Invalid ImmoGR UI snapshot.' });
    const serialized = JSON.stringify(snapshot);
    if (serialized.length > 48 * 1024) return res.status(413).json({ error: 'UI snapshot exceeds the 48 KB limit.' });
    try {
      const pool = await getPool();
      const run = await pool.query('SELECT id FROM immogr_runs WHERE id=$1', [runId]);
      if (!run.rows.length) return res.status(404).json({ error: 'Search run not found.' });
      await pool.query(`INSERT INTO immogr_ui_snapshots (run_id, snapshot) VALUES ($1, $2::jsonb)
        ON CONFLICT (run_id) DO UPDATE SET snapshot=EXCLUDED.snapshot, captured_at=now()`, [runId, serialized]);
      return res.status(201).json({ success: true, runId, captured: true, bytes: serialized.length });
    } catch (error) {
      console.error('[ImmoGR] UI snapshot save failed', String((error as Error)?.message || error).slice(0,160));
      return res.status(503).json({ error: 'Could not save the UI snapshot. Check database connectivity and migration 041.' });
    }
  });

  app.get('/api/immogr/runs/:runId/ui-snapshot', async (req, res) => {
    if (!requireOwner(req, res)) return;
    const runId = String(req.params.runId || '');
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(runId)) return res.status(400).json({ error: 'Invalid run ID.' });
    try {
      const pool = await getPool();
      const result = await pool.query('SELECT snapshot, captured_at FROM immogr_ui_snapshots WHERE run_id=$1', [runId]);
      if (!result.rows.length) return res.status(404).json({ success: false, code: 'UI_SNAPSHOT_NOT_FOUND' });
      return res.json({ success: true, runId, snapshot: result.rows[0].snapshot, capturedAt: result.rows[0].captured_at });
    } catch (error) {
      console.error('[ImmoGR] UI snapshot read failed', String((error as Error)?.message || error).slice(0,160));
      return res.status(503).json({ error: 'Could not read the UI snapshot. Check database connectivity and migration 041.' });
    }
  });

  app.get('/api/immogr/runs/:runId/events/stream', async (req, res) => {
    if (!requireOwner(req, res)) return;
    const requestedRunId = String(req.params.runId || '');
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestedRunId)) return res.status(400).json({ error: 'Invalid run ID.' });
    let pool: any;
    try { pool = await getPool(); } catch { return res.status(503).json({ error: 'ImmoGR event journal database unavailable.' }); }
    res.status(200);
    res.setHeader('Content-Type','text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control','no-cache, no-transform');
    res.setHeader('Connection','keep-alive');
    res.setHeader('X-Accel-Buffering','no');
    res.flushHeaders?.();
    res.write('data: ' + JSON.stringify({ eventType:'connected', runId:requestedRunId }) + '\n\n');
    let lastId = Math.max(0, Number(req.query.afterId) || 0);
    let closed = false, busy = false;
    const started = Date.now();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const finish = () => { if (closed) return; closed = true; if (timer) clearTimeout(timer); res.end(); };
    const poll = async () => {
      if (closed || busy) return;
      if (Date.now() - started > 15 * 60_000) return finish();
      busy = true;
      try {
        const result = await pool.query('SELECT id,event_type,payload,created_at FROM immogr_events WHERE run_id=$1 AND id>$2 ORDER BY id ASC LIMIT 100',[requestedRunId,lastId]);
        for (const row of result.rows) {
          lastId = Number(row.id);
          res.write('data: ' + JSON.stringify({ id:lastId,eventType:row.event_type,payload:row.payload,createdAt:row.created_at }) + '\n\n');
          if (row.event_type === 'run_completed' || row.event_type === 'run_failed') { busy = false; return finish(); }
        }
      } catch {
        res.write('data: ' + JSON.stringify({ eventType:'journal_error',message:'Could not read the event journal.' }) + '\n\n');
      } finally { busy = false; }
      if (!closed) timer = setTimeout(poll,1000);
    };
    res.on('close',finish);
    void poll();
  });


  // Temporary owner-token pilot: four localities × four selected sources, sequentially.
  // It uses search-engine grounding only; it never fetches source listing pages.
  app.post('/api/immogr/pilot', (req, res) => { if (!requireOwner(req, res)) return; return res.status(410).json({ success: false, code: 'LEGACY_SEARCH_DISABLED', error: 'Provider-based pilot search is disabled.' }); });

}