# Compare two texts

Show the changed lines between two versions, as a patch.

`unified` takes both texts, the two names for the heading, and how many unchanged lines to show around each change. The result is an ordinary patch that `git apply` can read.

`hunks` gives the same changes as data. `applied` applies a patch, and `turned_back` turns one around so that it undoes the change.
