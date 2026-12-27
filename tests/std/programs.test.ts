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
  }, 120_000);
});

const wasm_program = `use std/format/wasm
use std/format/binary
use std/compress/output
use std/encoding/hex
use std/text/text (split)

main : Text → Text
  t ↦ join (map (split t "\\n") answered) "\\n"

answered : Text → Text
  line ↦ split line " " ▷ ([name, a] ↦ from_hex a ▷ (b ↦ told name b ▷ (x ↦ x; ✗ _ ↦ "refused"); ✗ _ ↦ "?"); _ ↦ "?")

told : Text × Array Byte → Text ✗ BadPack
  "make", b    ↦ to_hex (write (with_function_names (factorial b) [(0, "factorial")]))
  "code", b    ↦ join (map (read b).functions (f ↦ join (map f.code (o ↦ o.name)) " ")) ","
  "names", b   ↦ join (map (function_names (read b)) (n, name ↦ decimal n ⧺ name)) ","
  "again", b   ↦ to_hex (write (read b))
  "open", _    ↦ to_hex (write (empty_module {functions = [Function {kind = 0, locals = [], code = [op "block" [Result NoResult]]}]}))
  "closed", _  ↦ to_hex (write (empty_module {functions = [Function {kind = 0, locals = [], code = [op "end" []]}]}))
  "strange", _ ↦ to_hex (write (empty_module {functions = [Function {kind = 0, locals = [], code = [op "i32.const" [Index 0]]}]}))
  _, _         ↦ "?"

factorial : Array Byte → Module
  content ↦ empty_module {
      types = [[Kind {shape = Calls {takes = [I32], returns = [I32]}, final = True, parents = []}]],
      functions = [Function {kind = 0, locals = [], code = [op "local.get" [Index 0], op "i32.eqz" [], op "if" [Result (OneResult I32)], op "i32.const" [Whole 1], op "else" [], op "local.get" [Index 0], op "local.get" [Index 0], op "i32.const" [Whole (-1)], op "i32.add" [], op "call" [Index 0], op "i32.mul" [], op "end" []]}],
      memories = [Limits {least = 1, most = None, shared = False, wide = False}],
      data = [Data {mode = Active 0 [op "i32.const" [Whole 200]], content}],
      exports = [Export {name = "factorial", space = Functions, index = 0}, Export {name = "memory", space = Memories, index = 0}]}
`;

describe.each(profiles)("WebAssembly modules in a %s build", (profile) => {
  const ask = (name: string, content: Buffer): string => asked(built(wasm_program, profile), [[name, content]])[0] ?? "";
  const made = (): Buffer => Buffer.from(ask("make", Buffer.from("hello")), "hex");
  const module_of = (...sections: string[]): Buffer => Buffer.from(`0061736d01000000${sections.join("")}`, "hex");
  const one_function = (body: string): Buffer => {
    const size = body.length / 2 + 1;
    return module_of("010401600000", "03020100", Buffer.from([10, size + 2, 1, size, 0]).toString("hex"), body);
  };

  test("a module made here runs", () => {
    const { exports } = new WebAssembly.Instance(new WebAssembly.Module(new Uint8Array(made())));
    const { factorial, memory } = exports;
    expect(factorial instanceof Function && factorial(5)).toBe(120);
    expect(memory instanceof WebAssembly.Memory && Buffer.from(memory.buffer, 200, 5).toString()).toBe("hello");
  });

  test("a module read and written again is the same, with its names", () => {
    expect(ask("again", made())).toBe(made().toString("hex"));
    expect(ask("names", made())).toBe("0factorial");
  });

  test("instructions of every prefix keep what they hold", () => {
    const body = "0240fb0801024180808080780b430000c07f44000000000000f07ffd0c000102030405060708090a0b0c0d0e0ffe1e02080e02010001d06e0b";
    expect(ask("code", one_function(body))).toBe("block array.new_fixed i32.const end f32.const f64.const v128.const i32.atomic.rmw.add br_table ref.null");
    expect(ask("again", one_function(body))).toBe(one_function(body).toString("hex"));
  });

  test("numbers written longer than needed become short, and numbers out of range are refused", () => {
    expect(ask("again", one_function("4185800020000b"))).toBe(one_function("410520000b").toString("hex"));
    expect(ask("code", one_function("41ffffffff0f0b"))).toBe("refused");
    expect(ask("code", one_function("4180808080800020000b"))).toBe("refused");
  });

  test("blocks that do not end, ends without a block and instructions with the wrong content are refused", () => {
    expect(["open", "closed", "strange"].map((name) => ask(name, Buffer.from("00", "hex")))).toEqual(["refused", "refused", "refused"]);
  });

  test("sections out of order, wrong sizes and missing bodies are refused", () => {
    const [types, kinds] = ["010401600000", "03020100"];
    expect([module_of(kinds, types), module_of(types, kinds), module_of("010501600000"), module_of("01ffffffff0f")].map((src) => ask("code", src))).toEqual(["refused", "refused", "refused", "refused"]);
  });

  test("damaged modules are refused or read, and never stop the program", () => {
    const questions = damaged(made()).map((part) => ["again", part] as const);
    expect(asked(built(wasm_program, profile), questions)).toHaveLength(questions.length);
  });
});
