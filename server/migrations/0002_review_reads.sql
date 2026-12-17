CREATE INDEX IF NOT EXISTS facts_comparison_updates ON facts(json_extract(data,'$.valid_from')) WHERE status='checked' AND json_type(data,'$.replaces_comparison')='text';
CREATE INDEX IF NOT EXISTS notes_record ON notes(on_id, id);
CREATE INDEX IF NOT EXISTS events_lane_action ON events(lane, action, seq);

-- Reconcile the two scoped regional observations without changing either source or verdict.
UPDATE facts SET data=json_set(data,'$.valid_to','2026-12-01')
WHERE id='F0193' AND subject='dots' AND key='regions'
  AND json_extract(evidence,'$.source')='S0003' AND text LIKE '%selected Plus%';

UPDATE facts SET key='regions',
  value=json_array('Worldwide, including EEA, UK and Switzerland (Plus, Pro, Business Standard and Business Premium)'),
  data=json_set(data,'$.valid_from','2026-12-02','$.replaces_comparison','F0193')
WHERE id='F7569' AND subject='dots' AND key IS NULL
  AND json_extract(evidence,'$.source')='S2135' AND text LIKE '%Business Standard and Business Premium%';
