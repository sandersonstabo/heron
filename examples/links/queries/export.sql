Link | select id,url,title,note,tags,updated from link where owner=$1 and deleted=false order by id
