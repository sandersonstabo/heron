Link | select id, url, title, note, tags, updated from link where owner = $1 and id = $2 and deleted = false
