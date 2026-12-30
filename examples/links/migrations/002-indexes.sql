create index by_owner on access_key(owner);
create index library on link(owner, deleted, id desc);
create index waiting on link(id) where pending;
create index search on link using gin(to_tsvector('simple', title || ' ' || note || ' ' || tags || ' ' || url));
