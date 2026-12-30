Link | update link set url=$1,title=$2,note=$3,tags=$4,updated=$5,pending=$6 where owner=$7 and id=$8 and deleted=false returning id,url,title,note,tags,updated
