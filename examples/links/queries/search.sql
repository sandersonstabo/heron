Found | select id, url, title, note, tags, updated from link
where owner = $1 and deleted = $2
and ($3::text = '' or $3 = any(string_to_array(tags, ',')))
and ($4::text = '' or to_tsvector('simple', title || ' ' || note || ' ' || tags || ' ' || url) @@ websearch_to_tsquery('simple', $4))
order by id desc limit $5 offset $6
