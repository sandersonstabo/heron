# Make unique ids

Make three kinds of UUID.

- Version 4 is random. Use it when an id must say nothing.
- Version 7 starts with the time, so new ids sort after old ones. That suits the keys of a database.
- Version 5 is made from a name, so the same name always gives the same id.

`entropy` asks the system for random bytes. They start a random source, and that source is passed from one id to the next. `wall_time` is in nanoseconds, and version 7 wants milliseconds.
