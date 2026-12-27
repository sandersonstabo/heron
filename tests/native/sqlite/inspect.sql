select id, hex(title) as title, case when body is not null then hex(body) end as body, price from notes order by id;
