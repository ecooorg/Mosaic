> **Document control (2026-12-05):** Historical audit evidence; recommendations are not binding until adopted in a canonical document. See [the documentation hierarchy](DOCUMENTATION_HIERARCHY.md) for authority and conflict resolution.

# Search-run audit for commit `54854ef`

> **Summary:** The search on `54854ef` technically finished within five minutes but produced no usable result. Direct crawling found no page mentioning the target localities. All 44 “results” came from Serper, and 43 were saved as candidates even though they were not rental listings. The analysis in the ChatGPT conversation got the counters right but drew two incorrect conclusions (see section 3).

---

## 1. Evidence used (G5)

* **Commit and deployment:** `54854ef` matches `HEAD main`. Render shows it live from `17:20:35 UTC`; this is the latest deployment.
* **One qualifying run:** discovery `d06d953f…` started at approximately `17:23:27 UTC` (my calculation: end time `17:27:31` minus `244.8 s`). It was followed by acquisition run `5cb2adf0…`, from `17:27:32` to `17:27:48`.
* **Excluded evidence:** I did not use any runs from before the deployment. I inspected Postgres and Render deployments read-only for cross-checking, in the “Z's workspace” (the only workspace available there).
* **Not checked:** GitHub CI (I did not have access to Actions at the time). The commit SHA is not recorded in the run itself, so its association with the deployment is established only by timing.

---

## 2. What the run showed

* **Duration.** The entire search took about `4 min 20 s`: `244.8 s` for discovery and `15.7 s` for acquisition. The database record covers only the second phase, so its `15.7 s` duration creates the misleading impression that the search was fast.
* **Provider order was respected.** Direct crawling returned `0` results, then Serper ran (`22` queries, `4.1 s)); Gemini was not called.
* **Direct crawling was ineffective in practice:**
  * `25` of `32` sources timed out after `15 s`; `6` were denied by `robots`/403; `1` source loaded but contained no mention of the target localities.
  * `802` pages were crawled out of the `160,000` allowed by the limit (`0.5%`), and none matched the target localities.
  * The second pass (about `375` source-seconds) added `84` pages in total. For `16` of the `25` sources, the increase was no more than two pages. It appears that the second pass starts crawling from scratch rather than resuming (an inference from indirect evidence; I did not read the entire codebase).
* **Serper output.** Of `180` links, `136` were rejected as unrelated domains and `44` were accepted. Only `7` of those mentioned the target localities. The rest were home pages, login pages, Comparis language variants, catalogues for Zurich, Arosa and all of Switzerland, sale listings rather than rentals, and a personal Facebook profile.
* **Extraction.** All `15` successfully loaded pages yielded `0` candidates (both deterministic and LLM methods found none). The Newhome page for Tschiertschen arrived as an empty shell with no links. RealAdvisor exposes JSON-LD, but it was not parsed. Exactly one evidence item was saved, and it was rejected.
* **The only genuine lead.** A Serper snippet from ImmoScout24 described a rental in Tschiertschen: 6.5 rooms, 218 m², CHF 3,400 (CHF 3,869 including additional charges). The page returned `403`, and the snippet was not retained as a candidate.

---

## 3. Where the ChatGPT analysis was inaccurate

* **“Finished in about 16 seconds”, “zero timeouts”.** Those figures describe only acquisition. Direct crawling had `25` timeouts in the first pass and another `25` in the second.
* **“17 of 32 sources are invisible; this is an observability problem.”** This confuses two stages. The direct-crawl log contains all `32` sources, once each. The `15` visible sources are those for which Serper returned links. The actual observability gap is different: the direct-crawl log is not persisted in the database, and the database run starts only after that stage.
* **The remaining findings are supported:** 403 counters (Homegate 9, Comparis 6), robots denials, irrelevant regions, the `direct_rental` versus `both` discrepancy, and the single evidence item.

---

## 4. Recommendations, in priority order

1. **Do not save non-listing pages as rental listings.** Add a page-type classifier (home page / catalogue / listing detail / other) and validate locality relevance before saving. This prevents home pages, login pages and Zurich results from entering `immogr_listings`. Facebook pages and personal profiles should be rejected entirely.
2. **Extract useful data from local catalogues and snippets:**
   * Parse JSON-LD and embedded page state (RealAdvisor, Newhome).
   * Keep the ImmoScout24 snippet as an unverified lead and its quoted text as evidence (this is rule 4 in `AGENTS`).
   * Capture sanitized page fixtures and add them to the tests.
3. **Make direct crawling productive.** Serper found URLs for the target localities in `4 s` that direct crawling did not find in `240 s`. Seed each source queue with locality-specific search URLs (available for ImmoScout24, Newhome, RealAdvisor and UrbanHome). Also: follow links by priority rather than breadth-first; discard language duplicates; and make a second pass resume the queue instead of restarting from the home page. Starting from search URLs expands the existing “start at the home page” rule and requires approval from the owner.
4. **Observability.** Persist the discovery phase in the database: start time, first- and second-pass durations, per-source log, and commit in `config_snapshot`. Fix cases such as `retrieved_no_locality_mentions` paired with reason `http_error` when the status is `200`, and the UI run category `direct_rental` when the actual mode is `both`.
5. **One overall deadline.** Discovery and acquisition are currently separate requests, and the `300 s` limit is checked only in the first. There was enough time in this run, but a slow second phase could exceed the overall limit. Use one deadline across both requests and add a test.
6. **Owner decision on conflicting rules.** The limit of `5,000` pages per source is incompatible with a `15 s` budget: only `0.5%` is effectively used. Options: keep fast searches and crawl sites incrementally between runs, or lower the limit to a realistic value. The first option affects the `AGENTS` rule against background automation and therefore requires explicit authorization.
7. **Restricted sources.** Flatfox, Tutti, Anibis, Facebook, Ron Orp, Comparis and Homegate deny crawling through `robots` or `403`; do not bypass those restrictions. For these sources, use only Serper snippets or official APIs and feeds, if available.

---

### Operations and security observations

* `SESSION_SECRET` and `GITHUB_WEBHOOK_SECRET` have identical fingerprints, as do `IMMOGR_PILOT_TOKEN` and `IMMOGR_RUN_SECRET`. This indicates secret reuse.
* The free Postgres instance expires on `2026-12-27` and allows access from `0.0.0.0/0`.
* The process restarted before `12` deployments in `13` minutes; each restart kills searches in progress. Prefer batching changes into one commit (G1).
* `docs/IMMOGR_ROADMAP.md` still describes the order “Serper, then Gemini”, which conflicts with `AGENTS`.
* `RENDER_CPU_COUNT=0.15` may explain the low crawl speed; this is a hypothesis that needs measurement.

---

### Criteria for the next qualifying run

*(After the next commit has been deployed live.)*

* The database contains no records without a mention of a target locality.
* At least one lead has evidence from direct crawling or a search snippet.
* The total duration is recorded in the database and does not exceed `300 s`.
* The second pass adds a meaningful number of pages.

---

*No code was changed and no searches were run for this audit. The recommendations can be turned into issues or implemented if requested.*
