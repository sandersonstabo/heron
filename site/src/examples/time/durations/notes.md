# Add lengths of time

Read lap times, add them and write the total.

`read_duration` understands forms such as `1m30s` and `95s`. A duration is a whole number of nanoseconds, so adding never rounds.

`try_map` stops at the first text that is not a duration and passes the failure on.
