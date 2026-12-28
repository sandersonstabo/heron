Stats | select coalesce(sum(id), 0) as amount, coalesce(max(id), sum(id)) as top, avg(id) as mean from notes;
