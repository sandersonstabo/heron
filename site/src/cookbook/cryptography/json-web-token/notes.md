# Check a JSON Web Token

Make a signed token for a user, and accept it only while it is valid.

`claims_in` checks the signature, the audience and the times, and only then gives the claims. You name the algorithms that you allow, so a token cannot choose a weaker one itself.

`time` and `slack` in `Expected` are in milliseconds, as given by the port `now`. The claim `exp` in the token is in seconds, as the standard says.

The content of a token is signed, not hidden. Anyone can read it, so do not put secrets there.
