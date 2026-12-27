import { describe, expect, test } from "vitest";
import { profiles, ran } from "./ran.ts";

const tables = `use std/format/csv
use std/text/text (split)

main : Text → Text
  t ↦ join (map (split t "\\u{1}") (part ↦ csv_text_with (rows part) ';')) "\\u{1}"

rows : Text → List (List Text)
  t ↦ read_csv t ▷ (found ↦ found; ✗ _ ↦ [["refused"]])
`;

describe.each(profiles)("text formats in a %s build", (profile) => {
  test("a table keeps separators, quotes and line breaks inside its cells", () => {
    const written = ['a,"b,c"\n1,"say ""hi"""', 'x;y,"two\nlines"\r\n', "", "\n", '"open', '"a"b', "é,,\n"];
    expect(ran(profile, tables, written.join("\u0001")).split("\u0001")).toEqual(['a;b,c\r\n1;"say ""hi"""\r\n', '"x;y";"two\nlines"\r\n', "", '""\r\n', "refused\r\n", "refused\r\n", "é;;\r\n"]);
  });
});
