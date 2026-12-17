-- These seven first-sitting corrections named their originals in the title
-- before the catalogue recorded the relationship. Keep both editions intact.
WITH links(correction, original) AS (
  VALUES ('B0008','B0004'), ('B0014','B0002'), ('B0015','B0004'),
         ('B0016','B0010'), ('B0017','B0013'), ('B0018','B0011'), ('B0019','B0007')
)
UPDATE books AS b
SET data = json_set(b.data, '$.corrects', l.original)
FROM links AS l
WHERE b.id = l.correction AND b.kind = 'report'
  AND b.title LIKE 'Correction%' AND instr(b.title, l.original) > 0
  AND json_extract(b.data, '$.corrects') IS NULL
  AND EXISTS (SELECT 1 FROM books p WHERE p.id = l.original AND p.kind = 'report');

WITH missing AS (
  SELECT c.id AS correction, p.id AS original
  FROM books c JOIN books p ON p.id = json_extract(c.data, '$.corrects')
  WHERE c.id IN ('B0008','B0014','B0015','B0016','B0017','B0018','B0019')
    AND c.kind = 'report' AND p.kind = 'report'
    AND c.title LIKE 'Correction%' AND instr(c.title, p.id) > 0
    AND NOT EXISTS (SELECT 1 FROM json_each(p.data, '$.corrected_by') x WHERE x.value = c.id)
)
UPDATE books AS b SET data = json_set(b.data, '$.corrected_by', (
  SELECT json_group_array(id) FROM (
    SELECT value AS id FROM json_each(b.data, '$.corrected_by')
    UNION ALL
    SELECT correction FROM missing WHERE original = b.id ORDER BY id
  )
))
WHERE b.id IN (SELECT original FROM missing);
