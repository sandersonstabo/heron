# Test without the outside

Give a port your own answer, so that a script can be tried anywhere.

`temperature` is a question to the outside. In a real program its answer comes from a sensor or a web service. `given temperature = …` answers it with a script of your own while the task runs.

The type of `main` shows that it worked. It needs only `print`, so the compiler guarantees that no real thermometer is asked.

This works for every port, also those of the library, such as `read`, `now` and `http.respond`.
