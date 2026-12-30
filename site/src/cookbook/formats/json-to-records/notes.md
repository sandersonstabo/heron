# Read JSON into your own type

Decode a station, change it, and write it back.

`shape` stands for the description of a type, and the compiler fills it in. There are no annotations and no code to generate. `decode_at` finds the type to build in the signature of `station`.

- `depth : 0‥500` is part of the type, so 900 is refused with the path to the field.
- A `Maybe` field can be left out of the text.
- `decode_at` takes a name for the source and gives a readable message. `decode` gives the failure as data.
