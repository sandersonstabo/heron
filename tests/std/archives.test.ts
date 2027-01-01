import { inflateSync } from "node:zlib";
import { describe, expect, test } from "vitest";
import { asked, built, damaged, profiles } from "./built.ts";

const program = `use std/format/tar as tar
use std/format/zip as zip
use std/format/zip (Member, Item)
use std/compress/output
use std/encoding/hex
use std/text/text (split)

main : Text → Text
  t ↦ join (map (split t "\\n") answered) "\\n"

answered : Text → Text
  line ↦ split line " " ▷ ([name, a] ↦ from_hex a ▷ (b ↦ told name b ▷ (x ↦ x; ✗ _ ↦ "refused"); ✗ _ ↦ "?"); _ ↦ "?")

told : Text × Array Byte → Text ✗ BadPack
  "tar", b  ↦ join (map (tar.unpack (tar.pack (tar.unpack b))) (e ↦ join [e.name, e.link, decimal (#e.content), decimal e.time] "|")) ","
  "fed", b  ↦ fed tar.unpacking b []
  "zip", b  ↦ zip_shown b ⧺ ";" ⧺ zip_shown (zip.pack (each_item b (zip.members b)))
  _, _      ↦ "?"

fed : tar.Unpacking × Array Byte × List Text → Text ✗ BadPack
  shrinks _, b, _ ↦ #b
  held, b, found ↦ tar.ended held ▷ (_ ↦ join (reverse found) "") when #b = 0
  held, b, found ↦ (#b < 333 ▷ (True ↦ #b; False ↦ 333)) ▷ (size ↦
      tar.take held (part b 0 size) ▷ (held, events ↦
      fed held (part b size (#b - size)) (reverse (map events event_shown) ⧺ found)))

event_shown : tar.Event → Text
  tar.Opened e size   ↦ join [e.name, e.link, decimal size, decimal e.time] "|" ⧺ "<"
  tar.Content here    ↦ text_of_bytes here ▷ (Some t ↦ t; None ↦ "?")
  tar.Closed          ↦ ">"

each_item : Array Byte × List Member → List Item ✗ BadPack
  _, []         ↦ []
  b, m ∷ rest  ↦ zip.item m.name (zip.content b m 100000) ∷ each_item b rest

zip_shown : Array Byte → Text ✗ BadPack
  b ↦ join (map (each_item b (zip.members b)) (i ↦ i.name ⧺ "|" ⧺ (text_of_bytes i.content ▷ (Some t ↦ t; None ↦ "")))) ","
`;

const zipped = Buffer.from("UEsDBBQAAAgIAAU5plgv+vhICwAAAHgAAAAGAAAAw6kudHh0y0jNyclXyKA7CQBQSwMEFAAAAAAABTmmWFXbsxoDAAAAAwAAAAEAAABicmF3UEsBAhQDFAAACAgABTmmWC/6+EgLAAAAeAAAAAYAAAAAAAAAAAAAAKSBAAAAAMOpLnR4dFBLAQIUAxQAAAAAAAU5plhV27MaAwAAAAMAAAABAAAAAAAAAAAAAACkgS8AAABiUEsFBgAAAAACAAIAYwAAAFEAAAAAAA==", "base64");
const tarred = inflateSync(Buffer.from("eNrt1T0OgkAQBeCpPcWeAGaWZbcyWlp6hU0kSkQkiAlX8hxeTIKJiYmERvCH922xk2mmejNBGITLta9Xid8kJQ2C77p+1to+6rYvrCUmVdMIzqfKl814miaJWRW+2s2vl+95M4KRLN6iP//WmM78swiJibVxjk2bf2tcRIqR/8Flx3yrcn9IEIVJKjKf5gPP6Mm/SMTP+WfHTQv5H0ENMABs1h+5/2m+p8/u/xe1s0ZI6TGO08T3PwAAAAAAAAAAAAAA/J8bv0/Prg==", "base64"));

describe.each(profiles)("archives in a %s build", (profile) => {
  test("files from Python are read, and read again after they are packed here", () => {
    const listed = `é.txt|${"hello ".repeat(20)},b|raw`;
    expect(asked(built(program, profile), [["zip", zipped], ["tar", tarred]])).toEqual([`${listed};${listed}`, `${"é".repeat(70)}||9|1700000000,plain||600|1700000000,link|plain|0|0`]);
  });

  test("an archive that arrives in parts tells its files as they come", () => {
    const [shown = ""] = asked(built(program, profile), [["fed", tarred]]);
    const whole = [...shown.matchAll(/([^<>]*)<([^<>]*)>/g)].map(([, head = "", content = ""]) => [head, content.length]);
    expect(whole).toEqual([[`${"é".repeat(70)}||9|1700000000`, 9], ["plain||600|1700000000", 600], ["link|plain|0|0", 0]]);
  });

  test("damaged archives are refused or read, and never stop the program", () => {
    const questions = ([["zip", zipped], ["tar", tarred], ["fed", tarred]] as const).flatMap(([name, whole]) => damaged(whole).map((content) => [name, content] as const));
    expect(asked(built(program, profile), questions)).toHaveLength(questions.length);
  });
});
