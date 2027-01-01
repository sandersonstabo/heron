# Store a password

Hash a password for storage, and check a login against it.

`bcrypt_text` gives a text that holds the method, the cost, the salt and the hash, so that one text is all you store. The salt is random and makes equal passwords look different.

The cost of 10 means 2¹⁰ rounds. Each step up doubles the time for you and for an attacker. `std/crypto/argon2` also costs memory, which makes guessing on graphics cards harder.

A password is an `Array Hidden`, a type that cannot be printed or compared. It cannot end up in a log by accident.
