# Read XML

List the entries of a feed.

`children` gives the elements with a name, `child` the first of them, and `attribute` a value from the tag. The last two give a `Maybe`, so a missing title has to be thought of.

`text_inside` joins all the text in an element and has already turned `&amp;` into `&`. The reader never opens other files or addresses that a document mentions.
