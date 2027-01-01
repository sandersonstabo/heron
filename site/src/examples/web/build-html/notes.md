# Build HTML

Write a page with a list, safely.

A hole with a `Text` is escaped, and a hole with `Html` is put in as it is. The two are different types, so text can only become markup through `html⟦…⟧`, or through `trusted_html`, which is easy to search for.

Tags that are not closed are found while the program is compiled. A page can also be a file of its own. `use html "page.html" as page` makes a function of it, with one input for each hole.
