# Encrypt a message

Seal a letter so that only someone with the key can read it, and nobody can change it.

`sealed_long` hides the content and adds 16 bytes that show whether anything was changed. `opened_long` gives either the content or a failure, never damaged content.

- The key is secret, 32 bytes long, and comes from `secret_entropy`.
- The nonce is 24 bytes and not secret. Use a new one for every message and send it along.
- The label is not hidden, but it is protected. Opening with another label fails, so a sealed letter cannot be passed off as a different one.
