# Take a URL apart

Read the path and the query, and follow a relative link.

`url_from` checks the address and gives a record. `query_pairs` splits the query and turns `%20` back into a space.

`resolved` follows a link the way a browser does. From `/birds/heron`, the link `../egret` leads to `/egret`.

Never build an address by joining text. Fill in a `Url` and use `url_text`, with `query_text` for the query.
