create table if not exists notes(id integer primary key, title text not null, body blob, price real not null default 0) strict;
create table edits(note integer references notes(id), tag text primary key);
create index edited on edits(note);
