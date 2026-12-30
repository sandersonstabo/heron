Claimed | update link set pending = false where id = (
    select id from link where pending and not deleted order by id for update skip locked limit 1
) returning id, url
