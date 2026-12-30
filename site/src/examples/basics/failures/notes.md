# Handle failures

Read an age from text, and answer differently for each way it can go wrong.

A function that can fail lists its failures after `✗`. Here they are `NotNumber`, from the library, and `Refusal`, which has two tags of its own.

`▷` followed by rules handles both outcomes. A rule that starts with `✗` receives a failure, and the others receive the value. The rules must cover every failure, or the ones that are left must stand in the type. Because `answer` promises plain `Text`, forgetting `TooOld` would be a compile error.
