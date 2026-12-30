# Fill in a template

Write a letter from a Mustache template and JSON values.

`{{name}}` is replaced by a value, and `{{#items}}` repeats its content for every item of a list. `{{name}}` escapes what HTML needs. `rendered_plain` leaves values as they are.

The last argument finds other templates by name, for `{{> footer}}`. `no_partials` says that there are none.

Use this when the template is data, for example when a customer can change it. When the page belongs to the program, [HTML inside Heron](/cookbook/web/build-html/) is checked by the compiler.
