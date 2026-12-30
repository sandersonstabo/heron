# Convert between time zones

Plan a meeting in Oslo and see what time it is in New York.

`Civil` is what a clock on the wall shows. `instant_in` turns it into a moment, which is the same everywhere, and `show_in_zone` shows that moment on another wall. Store moments, and convert when you show them.

On this day the distance is five hours and not six, because New York has already changed its clocks and Oslo has not.

The rules are written out here to keep the program independent of the machine. Usually you would write `find_zone "Europe/Oslo"`, which reads the files of the system.

A local time can come twice or never when the clocks change. `local_times` tells you which.
