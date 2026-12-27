with recursive series(n) as (select 1 union all select n + 1 from series where n < 50000)
insert into notes (title, body, price) select 'bulk', null, n + 0.5 from series;
