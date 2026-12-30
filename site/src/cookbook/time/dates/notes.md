# Count days

Count days between dates, add a month, and find Easter.

A `Day` is a date without a time or a zone. `day_number` turns it into a whole number, so the days between two dates are a subtraction.

A month after 31 January is 28 February, because `months_later` stays inside the shorter month. Weekdays count from Monday, so 4 is a Thursday.

Use `is_day` to check a date that comes from outside.
