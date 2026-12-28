Stats | select coalesce(sum(id), min(title)) as amount from notes;
