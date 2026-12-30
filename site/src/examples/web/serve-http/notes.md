# Serve HTTP

Answer with a page, with JSON, or with "not found".

`route` is a pure function from a request to a response. It can be checked with laws and tried without a server. `answered` makes a script of it, and `given http.respond = answered` puts it to work.

A name in the query goes into the page through a hole in `html⟦…⟧`. It is escaped, so `<Ada>` is shown as text.

To listen on every address of the machine, use `"0.0.0.0"`.
