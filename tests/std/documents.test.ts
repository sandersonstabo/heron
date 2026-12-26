import { describe, expect, test } from "vitest";
import { asked, built, damaged, profiles } from "./built.ts";

const program = `use std/format/pdf/document
use std/format/pdf/text
use std/format/pdf/draw as draw
use std/format/pdf/draw (Mark, Page, Font, Family, Colour)
use std/compress/output
use std/encoding/hex
use std/text/text (split, replace)

main : Text → Text
  t ↦ join (map (split t "\\n") answered) "\\n"

answered : Text → Text
  line ↦ split line " " ▷ ([name, a] ↦ from_hex a ▷ (b ↦ told name b ▷ (x ↦ replace (replace x "\\n" "|") "\\f" "/"; ✗ _ ↦ "refused"); ✗ _ ↦ "?"); _ ↦ "?")

told : Text × Array Byte → Text ✗ BadPack
  "read", b  ↦ file_text (open b 100000)
  "draw", b  ↦ file_text (open (draw.document (drawn (text_of_bytes b ▷ (Some t ↦ t; None ↦ ""))) [("Title", "å")]) 100000)
  _, _       ↦ "?"

drawn : Text → List Page ✗ BadPack
  t ↦ draw.broken_lines (draw.bold Sans) 10 120 t ▷ (lines ↦ [Page {width = 200, height = 300, marks = each_line lines 280}])

each_line : List Text × F64 → List Mark
  [], _        ↦ []
  t ∷ rest, y  ↦ Words {x = 10, y, font = draw.bold Sans, size = 10, colour = Colour 0 0 0, text = t} ∷ each_line rest (y - 12)
`;

const documents: ReadonlyArray<readonly [string, string]> = [
  ["packed as text", "JVBERi0xLjMKJZOMi54gUmVwb3J0TGFiIEdlbmVyYXRlZCBQREYgZG9jdW1lbnQgKG9wZW5zb3VyY2UpCjEgMCBvYmoKPDwKL0YxIDIgMCBSIC9GMiA0IDAgUgo+PgplbmRvYmoKMiAwIG9iago8PAovQmFzZUZvbnQgL0hlbHZldGljYSAvRW5jb2RpbmcgL1dpbkFuc2lFbmNvZGluZyAvTmFtZSAvRjEgL1N1YnR5cGUgL1R5cGUxIC9UeXBlIC9Gb250Cj4+CmVuZG9iagozIDAgb2JqCjw8Ci9Db250ZW50cyA5IDAgUiAvTWVkaWFCb3ggWyAwIDAgMzAwIDIwMCBdIC9QYXJlbnQgOCAwIFIgL1Jlc291cmNlcyA8PAovRm9udCAxIDAgUiAvUHJvY1NldCBbIC9QREYgL1RleHQgL0ltYWdlQiAvSW1hZ2VDIC9JbWFnZUkgXQo+PiAvUm90YXRlIDAgL1RyYW5zIDw8Cgo+PiAKICAvVHlwZSAvUGFnZQo+PgplbmRvYmoKNCAwIG9iago8PAovQmFzZUZvbnQgL1RpbWVzLUJvbGQgL0VuY29kaW5nIC9XaW5BbnNpRW5jb2RpbmcgL05hbWUgL0YyIC9TdWJ0eXBlIC9UeXBlMSAvVHlwZSAvRm9udAo+PgplbmRvYmoKNSAwIG9iago8PAovQ29udGVudHMgMTAgMCBSIC9NZWRpYUJveCBbIDAgMCAzMDAgMjAwIF0gL1BhcmVudCA4IDAgUiAvUmVzb3VyY2VzIDw8Ci9Gb250IDEgMCBSIC9Qcm9jU2V0IFsgL1BERiAvVGV4dCAvSW1hZ2VCIC9JbWFnZUMgL0ltYWdlSSBdCj4+IC9Sb3RhdGUgMCAvVHJhbnMgPDwKCj4+IAogIC9UeXBlIC9QYWdlCj4+CmVuZG9iago2IDAgb2JqCjw8Ci9QYWdlTW9kZSAvVXNlTm9uZSAvUGFnZXMgOCAwIFIgL1R5cGUgL0NhdGFsb2cKPj4KZW5kb2JqCjcgMCBvYmoKPDwKL0F1dGhvciAoYW5vbnltb3VzKSAvQ3JlYXRpb25EYXRlIChEOjIwMDAwMTAxMDAwMDAwKzAwJzAwJykgL0NyZWF0b3IgKGFub255bW91cykgL0tleXdvcmRzICgpIC9Nb2REYXRlIChEOjIwMDAwMTAxMDAwMDAwKzAwJzAwJykgL1Byb2R1Y2VyIChSZXBvcnRMYWIgUERGIExpYnJhcnkgLSBcKG9wZW5zb3VyY2VcKSkgCiAgL1N1YmplY3QgKHVuc3BlY2lmaWVkKSAvVGl0bGUgKHVudGl0bGVkKSAvVHJhcHBlZCAvRmFsc2UKPj4KZW5kb2JqCjggMCBvYmoKPDwKL0NvdW50IDIgL0tpZHMgWyAzIDAgUiA1IDAgUiBdIC9UeXBlIC9QYWdlcwo+PgplbmRvYmoKOSAwIG9iago8PAovRmlsdGVyIFsgL0FTQ0lJODVEZWNvZGUgL0ZsYXRlRGVjb2RlIF0gL0xlbmd0aCAxNjYKPj4Kc3RyZWFtCkdhclcwWW11QE4mNENsWkBTM2skRzQxNnAsWiVXXUdtdWNwTSIudScoazpFWDItUUFBLUJrcCY3ayIlRDhLV0xlWVw9RV5PPC5yYSg6JEZUZm5ZbiVrOmBbQEoySmhUN2NaWitZJzZgZTM5RGdcX2dIaGlGMUosLTlcTSUmaE1oY1lGOkdCJCs9RzdxTzNiSWQ7dCpCMWtAImNgPkBcOElQcTopfj5lbmRzdHJlYW0KZW5kb2JqCjEwIDAgb2JqCjw8Ci9GaWx0ZXIgWyAvQVNDSUk4NURlY29kZSAvRmxhdGVEZWNvZGUgXSAvTGVuZ3RoIDEwOQo+PgpzdHJlYW0KR2FwUWgwRT1GLDBVXEgzVFxwTllUXlFLaz90Yz5JUCw7VyNVMV4yM2loUEVNXz9DXTZfQ0JGLzI4VFZpKGA0WlNqPTRpLUE+Q145VixpZy8nSTlRUkMrPW1JLj4yQWM8JURuZyEmJFlVaCN+PmVuZHN0cmVhbQplbmRvYmoKeHJlZgowIDExCjAwMDAwMDAwMDAgNjU1MzUgZiAKMDAwMDAwMDA2MSAwMDAwMCBuIAowMDAwMDAwMTAyIDAwMDAwIG4gCjAwMDAwMDAyMDkgMDAwMDAgbiAKMDAwMDAwMDQwMiAwMDAwMCBuIAowMDAwMDAwNTEwIDAwMDAwIG4gCjAwMDAwMDA3MDQgMDAwMDAgbiAKMDAwMDAwMDc3MiAwMDAwMCBuIAowMDAwMDAxMDMzIDAwMDAwIG4gCjAwMDAwMDEwOTggMDAwMDAgbiAKMDAwMDAwMTM1NCAwMDAwMCBuIAp0cmFpbGVyCjw8Ci9JRCAKWzwxYzE3ODE5OGZiZGZhNTFiMjU5OTVkODlkNDEwMjA0Mz48MWMxNzgxOThmYmRmYTUxYjI1OTk1ZDg5ZDQxMDIwNDM+XQolIFJlcG9ydExhYiBnZW5lcmF0ZWQgUERGIGRvY3VtZW50IC0tIGRpZ2VzdCAob3BlbnNvdXJjZSkKCi9JbmZvIDcgMCBSCi9Sb290IDYgMCBSCi9TaXplIDExCj4+CnN0YXJ0eHJlZgoxNTU0CiUlRU9GCg=="],
  ["without its table", "JVBERi0xLjMKJZOMi54gUmVwb3J0TGFiIEdlbmVyYXRlZCBQREYgZG9jdW1lbnQgKG9wZW5zb3VyY2UpCjEgMCBvYmoKPDwKL0YxIDIgMCBSIC9GMiA0IDAgUgo+PgplbmRvYmoKMiAwIG9iago8PAovQmFzZUZvbnQgL0hlbHZldGljYSAvRW5jb2RpbmcgL1dpbkFuc2lFbmNvZGluZyAvTmFtZSAvRjEgL1N1YnR5cGUgL1R5cGUxIC9UeXBlIC9Gb250Cj4+CmVuZG9iagozIDAgb2JqCjw8Ci9Db250ZW50cyA5IDAgUiAvTWVkaWFCb3ggWyAwIDAgMzAwIDIwMCBdIC9QYXJlbnQgOCAwIFIgL1Jlc291cmNlcyA8PAovRm9udCAxIDAgUiAvUHJvY1NldCBbIC9QREYgL1RleHQgL0ltYWdlQiAvSW1hZ2VDIC9JbWFnZUkgXQo+PiAvUm90YXRlIDAgL1RyYW5zIDw8Cgo+PiAKICAvVHlwZSAvUGFnZQo+PgplbmRvYmoKNCAwIG9iago8PAovQmFzZUZvbnQgL1RpbWVzLUJvbGQgL0VuY29kaW5nIC9XaW5BbnNpRW5jb2RpbmcgL05hbWUgL0YyIC9TdWJ0eXBlIC9UeXBlMSAvVHlwZSAvRm9udAo+PgplbmRvYmoKNSAwIG9iago8PAovQ29udGVudHMgMTAgMCBSIC9NZWRpYUJveCBbIDAgMCAzMDAgMjAwIF0gL1BhcmVudCA4IDAgUiAvUmVzb3VyY2VzIDw8Ci9Gb250IDEgMCBSIC9Qcm9jU2V0IFsgL1BERiAvVGV4dCAvSW1hZ2VCIC9JbWFnZUMgL0ltYWdlSSBdCj4+IC9Sb3RhdGUgMCAvVHJhbnMgPDwKCj4+IAogIC9UeXBlIC9QYWdlCj4+CmVuZG9iago2IDAgb2JqCjw8Ci9QYWdlTW9kZSAvVXNlTm9uZSAvUGFnZXMgOCAwIFIgL1R5cGUgL0NhdGFsb2cKPj4KZW5kb2JqCjcgMCBvYmoKPDwKL0F1dGhvciAoYW5vbnltb3VzKSAvQ3JlYXRpb25EYXRlIChEOjIwMDAwMTAxMDAwMDAwKzAwJzAwJykgL0NyZWF0b3IgKGFub255bW91cykgL0tleXdvcmRzICgpIC9Nb2REYXRlIChEOjIwMDAwMTAxMDAwMDAwKzAwJzAwJykgL1Byb2R1Y2VyIChSZXBvcnRMYWIgUERGIExpYnJhcnkgLSBcKG9wZW5zb3VyY2VcKSkgCiAgL1N1YmplY3QgKHVuc3BlY2lmaWVkKSAvVGl0bGUgKHVudGl0bGVkKSAvVHJhcHBlZCAvRmFsc2UKPj4KZW5kb2JqCjggMCBvYmoKPDwKL0NvdW50IDIgL0tpZHMgWyAzIDAgUiA1IDAgUiBdIC9UeXBlIC9QYWdlcwo+PgplbmRvYmoKOSAwIG9iago8PAovRmlsdGVyIFsgL0FTQ0lJODVEZWNvZGUgL0ZsYXRlRGVjb2RlIF0gL0xlbmd0aCAxNjYKPj4Kc3RyZWFtCkdhclcwWW11QE4mNENsWkBTM2skRzQxNnAsWiVXXUdtdWNwTSIudScoazpFWDItUUFBLUJrcCY3ayIlRDhLV0xlWVw9RV5PPC5yYSg6JEZUZm5ZbiVrOmBbQEoySmhUN2NaWitZJzZgZTM5RGdcX2dIaGlGMUosLTlcTSUmaE1oY1lGOkdCJCs9RzdxTzNiSWQ7dCpCMWtAImNgPkBcOElQcTopfj5lbmRzdHJlYW0KZW5kb2JqCjEwIDAgb2JqCjw8Ci9GaWx0ZXIgWyAvQVNDSUk4NURlY29kZSAvRmxhdGVEZWNvZGUgXSAvTGVuZ3RoIDEwOQo+PgpzdHJlYW0KR2FwUWgwRT1GLDBVXEgzVFxwTllUXlFLaz90Yz5JUCw7VyNVMV4yM2loUEVNXz9DXTZfQ0JGLzI4VFZpKGA0WlNqPTRpLUE+Q145VixpZy8nSTlRUkMrPW1JLj4yQWM8JURuZyEmJFlVaCN+PmVuZHN0cmVhbQplbmRvYmoK"],
  ["with objects in streams", "JVBERi0xLjUKNiAwIG9iajw8L1R5cGUvT2JqU3RtL04gNS9GaXJzdCAyNy9GaWx0ZXIvRmxhdGVEZWNvZGUvTGVuZ3RoIDIwMD4+c3RyZWFtCnjabU7LCgIxDPyV/EFa6xPEgy8EL6LeFg91N7sW1la3qeDf2/awKJhDQmYyM5EgYABKgAIpFAxBKgUjkOMhzOd4fj8IV5p16xo86IZ8PBZwXCx6NqO4N5UvVKKiRewXXLlgGQZ4JO9CV5KPgq2znEYMyCapfoyiyjJZ9jD5E9OzxTRnfNHJGU/hymlJiMSl9pThHbUvYlNq3NjSVcY2UbU2dU0d2fhYIfEZHFN1bVuquV8609wY6V5pf8NgjRCb2SW//AG+3mAfCmVuZHN0cmVhbWVuZG9iago3IDAgb2JqPDwvRmlsdGVyL0ZsYXRlRGVjb2RlL0xlbmd0aCAxMDY+PnN0cmVhbQp42h3LMQ6CQBAF0Kv8cqYgzi5wAE2wsJ6OsSDsEiG4GwTD9UG717yb4nKHE+gAL3D1qQC6ou8Gq2AiJfZxe/3klm/e4moeRl0KeOdPNGadICj8P7a0xp5ryilwUYnQPKbIT32g0QPyfB1KCmVuZHN0cmVhbWVuZG9iago4IDAgb2JqPDwvRmlsdGVyL0ZsYXRlRGVjb2RlL0xlbmd0aCA0MT4+c3RyZWFtCnjacwpR0HdTMDRSCElT0CjJSFXIS60oUShITE/VVAjJUnANAQCW7wluCmVuZHN0cmVhbWVuZG9iago5IDAgb2JqPDwvVHlwZS9YUmVmL1dbMSAyIDFdL1NpemUgMTAvUm9vdCAxIDAgUi9EZWNvZGVQYXJtczw8L1ByZWRpY3RvciAxMi9Db2x1bW5zIDQ+Pi9GaWx0ZXIvRmxhdGVEZWNvZGUvTGVuZ3RoIDM5Pj5zdHJlYW0KeNpjYmBg+M/ExMDGyARkYRD/GZj/MDEwKjEAuauBBGMmAwBcIARXCmVuZHN0cmVhbWVuZG9iagpzdGFydHhyZWYKNTc1CiUlRU9G"],
];

describe.each(profiles)("documents in a %s build", (profile) => {
  test("the text of a PDF comes out page by page, whichever way its objects are kept", () => {
    const found = asked(built(program, profile), documents.map(([, content]) => ["read", Buffer.from(content, "base64")]));
    expect(found).toEqual(documents.map(() => "A café — with “quotes” (and more)|second line/the next page"));
  });

  test("a drawn text is broken into lines that fit, and is read back", () => {
    expect(asked(built(program, profile), [["draw", Buffer.from("a word that is (much) too long for one line of naïve text")]])).toEqual(["a word that is (much) too|long for one line of naïve|text"]);
    expect(asked(built(program, profile), [["draw", Buffer.from("漢")]])).toEqual(["refused"]);
  });

  test("damaged documents are refused or read, and never stop the program", () => {
    const questions = documents.flatMap(([, content]) => damaged(Buffer.from(content, "base64")).map((part) => ["read", part] as const));
    expect(asked(built(program, profile), questions)).toHaveLength(questions.length);
  });
});
