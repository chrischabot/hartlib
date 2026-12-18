-- The two questions every brief asks of the largest tables, answered without reading them through.
CREATE INDEX facts_review_by ON facts (status, review_by);
CREATE INDEX sources_arrivals ON sources (id) WHERE json_extract(data, '$.arrival') IS NOT NULL AND json_extract(data, '$.dismissed') IS NULL AND status = 'read';
