# Read standard input

Count the lines, words and bytes that are piped in.

When `main` is a plain function from `Text` to `Text`, Heron reads standard input, calls it and prints the answer. There is nothing to open, close or print.

`#` gives the number of items in a list or an array. It does not work on `Text`, because a text has more than one length, so this program asks for `bytes`.

To handle input that never ends, read [line by line](/cookbook/files/line-by-line/).
