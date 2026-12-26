import { describe, expect, test } from "vitest";
import { asked, built, damaged, profiles } from "./built.ts";

const elf_program = `use std/format/elf
use std/format/binary
use std/compress/output
use std/encoding/hex
use std/text/text (split)

main : Text → Text
  t ↦ join (map (split t "\\n") answered) "\\n"

answered : Text → Text
  line ↦ split line " " ▷ ([name, a] ↦ from_hex a ▷ (b ↦ told name b ▷ (x ↦ x; ✗ _ ↦ "refused"); ✗ _ ↦ "?"); _ ↦ "?")

told : Text × Array Byte → Text ✗ BadPack
  "make", b     ↦ to_hex (write (with_relocations (with_symbols (object_file x86_64 [code_section b]) [Symbol {name = "run", value = 0, size = #b, bind = 1, kind = 2, visibility = 0, section = 1}, Symbol {name = "", value = 0, size = 0, bind = 0, kind = 3, visibility = 0, section = 1}, Symbol {name = "other", value = 0, size = 0, bind = 1, kind = 0, visibility = 0, section = 0}]) 1 [Relocation {offset = 1, symbol = 3, kind = 4, addend = -4}]))
  "program", b  ↦ to_hex (write (executable arm64 0x10000 [(0x10000, 5, 0, b), (0x20000, 6, 100, b)]))
  "read", b     ↦ read b ▷ (e ↦ join ([decimal e.machine, decimal e.entry] ⧺ map e.segments (s ↦ decimal s.address ⧺ "+" ⧺ decimal s.memory_size ⧺ "@" ⧺ decimal (s.offset mod 0x1000)) ⧺ each_section e e.sections) ",")
  "again", b    ↦ write (read b) ▷ (made ↦ made = b ▷ (True ↦ "same"; False ↦ "other"))
  _, _          ↦ "?"

code_section : Array Byte → Section
  content ↦ Section {name = ".text", kind = 1, flags = 6, address = 0, offset = 0, size = #content, link = 0, info = 0, align = 16, entry_size = 0, content}

each_section : Elf × List Section → List Text ✗ BadPack
  _, []         ↦ []
  e, s ∷ rest  ↦ (s.kind ▷ (
      2 ↦ map (symbols e s) (y ↦ y.name ⧺ ":" ⧺ decimal y.section);
      4 ↦ map (relocations e s) (r ↦ decimal r.offset ⧺ ">" ⧺ decimal r.symbol ⧺ decimal r.addend);
      _ ↦ [s.name])) ⧺ each_section e rest
`;

describe.each(profiles)("ELF files in a %s build", (profile) => {
  const code = Buffer.from("e800000000c3", "hex");
  const made = (name: string): Buffer => Buffer.from(asked(built(elf_program, profile), [[name, code]])[0] ?? "", "hex");

  test("an object file keeps its sections, symbols and relocations, with the local symbols first", () => {
    expect(asked(built(elf_program, profile), [["read", made("make")], ["again", made("make")]])).toEqual([
      "62,0,,.text,:0,:1,run:1,other:0,.strtab,1>3-4,.shstrtab",
      "same",
    ]);
  });

  test("the parts of a program lie at the same place in a page as in memory", () => {
    expect(asked(built(elf_program, profile), [["read", made("program")], ["again", made("program")]])).toEqual(["183,65536,65536+6@0,131072+100@0", "same"]);
  });

  test("damaged files are refused or read, and never stop the program", () => {
    const questions = [...damaged(made("make")), ...damaged(made("make").subarray(0, 64)).map((head) => Buffer.concat([head, made("make").subarray(head.length)]))].map((part) => ["read", part] as const);
    expect(asked(built(elf_program, profile), questions)).toHaveLength(questions.length);
  });
});
