Counted | with inserted as (
    insert into link(owner,url,title,note,tags,updated,deleted,pending)
    select $1, url, title, note, tags, $2, false, title = ''
    from jsonb_to_recordset($3::text::jsonb) as bookmarks(url text,title text,note text,tags text)
    returning id
) select count(*) as attempts from inserted
