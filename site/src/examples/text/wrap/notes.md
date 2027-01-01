# Wrap text to a width

Break a paragraph into lines of at most 32 columns.

`wrapped` breaks where the Unicode rules allow it, so it also works for languages that do not put spaces between words. It counts terminal columns, in which a Chinese character takes two.

`line_pieces` gives the places where a line may or must break, for a layout of your own.
