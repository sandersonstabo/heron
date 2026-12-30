Counted | insert into attempt(name, since, attempts) values ($1, $2, 1)
on conflict(name) do update set
attempts = case when attempt.since <= excluded.since - 900 then 1 else attempt.attempts + 1 end,
since = case when attempt.since <= excluded.since - 900 then excluded.since else attempt.since end
returning attempts
