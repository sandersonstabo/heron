# Sign with a shared key

Prove that a request came from someone who knows the key.

HMAC mixes the key into a hash. Without the key nobody can make the signature for another amount. This is how webhooks and signed links are usually protected.

`method` is the hash as a value, so `hmac` works over any hash in the library.

Compare signatures with `same_bytes`. It always takes the same steps, while `=` stops at the first difference and tells an attacker how much was right.
