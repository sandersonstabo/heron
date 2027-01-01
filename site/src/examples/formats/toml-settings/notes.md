# Read settings

Load a settings file and refuse values that make no sense.

The type says what is allowed. A port is from 1 to 65535, and there are 1 to 64 workers. A `[server]` table becomes the record in the field `server`.

After `settings` has given its answer, the rest of the program can rely on it without checking again. A mistake is reported with the file and the field before anything starts.
