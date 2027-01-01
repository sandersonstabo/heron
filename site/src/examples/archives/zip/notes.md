# Make and read a zip file

Put two notes in an archive, list them, and take one out.

`item` makes an entry from a name and its bytes, and `pack` gives the whole archive as bytes, ready for `write_bytes` or an HTTP reply.

`members` reads only the list at the end of the archive. `content` unpacks a single file, up to a largest size.

Before you write files to disk under the names in an archive, check that a name does not lead out of the folder with `..`.
