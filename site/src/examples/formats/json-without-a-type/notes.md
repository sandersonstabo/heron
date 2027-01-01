# Pick values out of JSON

Take a few values from a large reply without describing all of it.

`parse_json` gives a tree. `list_in` and `text_in` look up a member and check its kind. They fail with the name of the member and what was expected.

To write JSON, put the values into `json⟦…⟧`. The text around the holes is checked while the program is compiled, and a hole always holds a whole value, so quotes in a title cannot break anything.
