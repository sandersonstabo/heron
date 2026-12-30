# Replace a file safely

Change a file so that a crash leaves either the old or the new one, never half.

The new content goes into a file beside the old one. `sync` waits until it is stored, and `rename` then puts it in the old one's place in a single step.

`Fresh` makes an empty file for writing. The file has to be on the same disk as the old one, which is why it stands in the same folder.

`ports Replacing` gives the five ports one name, so the signatures stay readable.
