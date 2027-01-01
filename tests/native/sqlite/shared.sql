create table if not exists notes(id integer primary key, title text not null unique) strict;
create table if not exists marks(title text not null) strict;
