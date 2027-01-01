# Find the next time of a schedule

List the next three times for "weekdays at 07:30".

The five fields are minute, hour, day of the month, month and weekday, as in cron. `next_civil` gives the first time after the one you pass.

It gives `None` when there is no such time, for example for 30 February. For a schedule in a real place use `next_time`, which takes a zone and handles the change of the clocks.
