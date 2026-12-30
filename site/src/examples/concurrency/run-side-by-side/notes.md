# Do two things at once

Start two tasks and wait for both.

`start` lets a task run beside the script and gives a `Running`. `wait` gives its result. The water is done first, although the reeds were started first.

If a started task stops with a fault, for example after a division by zero, `wait` fails with `Fault` and a message.

Tasks take turns at every `←`. What stands between two arrows is never interrupted. To spread a calculation over the cores, use [`map∥`](/examples/collections/use-every-core/).
