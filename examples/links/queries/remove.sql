Link | update link set deleted=$1,updated=$2 where owner=$3 and id=$4 and deleted=$5 returning id,url,title,note,tags,updated
