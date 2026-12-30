# Turn Markdown into HTML

Show a comment from a visitor without letting it run scripts.

`read_markdown` gives a tree, with the tables, task lists and bare links that GitHub has. `safe_markdown_html` leaves out raw HTML and links that run code.

`markdown_html` keeps raw HTML. Only use it for text you wrote yourself.
