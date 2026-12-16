-- Reject historical qualified rows without complete evidence from their own fetched detail page.
UPDATE immogr_listings l
SET qualification_state='rejected', updated_at=now()
WHERE l.qualification_state='qualified_candidate'
  AND NOT EXISTS (
    SELECT 1 FROM immogr_source_pages sp
    WHERE sp.final_url=l.canonical_url
      AND sp.retrieval_status='retrieved'
      AND sp.metadata->>'pageType'='listing_detail'
      AND (SELECT count(DISTINCT e.field_name) FROM immogr_evidence e
           WHERE e.listing_id=l.id AND e.source_page_id=sp.id
             AND e.field_name IN ('rentalOffer','locality','propertyType','rooms','priceAmount','currency','pricePeriod'))=7
  );
