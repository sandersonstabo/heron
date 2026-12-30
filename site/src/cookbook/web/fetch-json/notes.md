# Fetch JSON

Ask a server for data and read it into records.

`http.fetch` works for `http://` and `https://`. It succeeds as soon as there is an answer, also when that is 404, so the first rule of `repositories` accepts only status 200.

Decoding is an ordinary function that needs no network. You can try it on a text that you saved.

`http.Client` is the group of ports that a client needs. For other methods and headers, use `ask_for`.
