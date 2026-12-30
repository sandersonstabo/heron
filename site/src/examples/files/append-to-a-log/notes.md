# Add lines to a log

Write a line with the time at the end of a file.

`append_to` makes the file when it is not there and never touches what it already holds.

`wall_time` gives nanoseconds since 1970, and `show_in_utc` writes that in the form of ISO 8601. With UTC, lines from different machines can be sorted as text.
