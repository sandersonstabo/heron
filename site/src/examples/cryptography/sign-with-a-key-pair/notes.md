# Sign with a key pair

Sign a release so that anyone can check it and only you can make it.

The private key is 32 random bytes that never leave your machine. The public key is worked out from it and can be given to everyone.

`verify` gives a plain `Bool`, because its inputs are all public. Changing a single letter of the content makes it `False`.

With a [shared key](/examples/cryptography/sign-with-a-shared-key/), whoever can check a signature can also make one. With a key pair they cannot.
