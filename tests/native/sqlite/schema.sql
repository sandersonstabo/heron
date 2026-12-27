create table if not exists notes (
  id integer primary key,
  title text not null,
  body blob,
  price real not null
) strict;
create index if not exists by_title on notes(title);
