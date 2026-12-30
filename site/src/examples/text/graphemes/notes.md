# Measure text

See why a text has more than one length.

- `grapheme_count` counts what a reader sees as one character.
- `columns` is the width in a terminal.
- `#(bytes t)` is the size in UTF-8, as in a file.

The astronaut is one character to a reader, built from three code points that take eleven bytes. Heron does not define `#` on `Text`, so you always say which size you mean.

Use `graphemes` to cut text without splitting a character.
