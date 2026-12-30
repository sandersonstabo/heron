Link | insert into link(owner, url, title, note, tags, updated, deleted, pending) values ($1,$2,$3,$4,$5,$6,false,$7) returning id, url, title, note, tags, updated
