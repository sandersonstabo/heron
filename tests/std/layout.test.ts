import { expect, test } from "vitest";
import { compiler, problems, run, write_files } from "../heron.ts";

const source = `use std/format/layout
use std/number/integer (hex)
use std/text/text (pad_start)

Header = Header {version : 0‥15, words : 0‥15, service : Byte, total : 0‥0xffff, id : 0‥0xffff, flags : 0‥7, offset : 0‥0x1fff, life : Byte, protocol : Byte, check : 0‥0xffff, source : Array Byte, target : Array Byte, options : Array Byte}

header : Layout Header = layout⟦Header
  version  : u4
  words    : u4
  service  : u8
  total    : u16
  id       : u16
  flags    : u3
  offset   : u13
  life     : u8
  protocol : u8
  check    : u16
  source   : bytes 4
  target   : bytes 4
  options  : bytes (words * 4 - 20)
⟧

Message = Hello {version : 0‥0xffff, names : List Text} ⊎ Data {content : Array Byte} ⊎ Bye ⊎ Other {kind : Byte, content : Array Byte}

message : Layout Message = layout⟦u8 in u24
  1 = Hello
    version : u16
    names   : list (text in u8) in u16
  2 = Data
    content : bytes
  3 = Bye
  kind = Other
    content : bytes
⟧

Mixed = Mixed {small : -8388608‥8388607, word : ℤ mod 2^32, long : ℤ mod 2^64, half : F32, whole : F64, yes : Bool, no : Bool, label : Text, count : ℤ, numbers : List (0‥0xffff), points : List Point, title : Text}
Point = Point (0‥255) (0‥255)

point : Layout Point = layout⟦Point a : u8, b : u8⟧

mixed : Layout Mixed = layout⟦Mixed
  _       : "PK"
  small   : i24 little
  word    : w32 little
  long    : w64
  half    : f32
  whole   : f64 little
  yes     : bit
  _       : u6 = 5
  no      : bit
  label   : text to 0
  _       : pad 4
  count   : varint
  numbers : list u16 of quic_int
  points  : list ⟨point⟩ (count - 1)
  title   : text in u8
⟧

shown : Array Byte → Text
  b ↦ shown_from b 0 ""

shown_from : Array Byte × ℤ × Text → Text
  b, at, t  ↦ t   when at ≥ #b
  b, at, t  ↦ shown_from b (at + 1) (t ⧺ pad_start (hex (item_at b at)) 2 '0')

round : ∀ A. A × Layout A → Text
  x, l ↦ pack x l ▷ (b ↦ shown b ⧺ (unpack b l ▷ (y ↦ pack y l ▷ (again ↦ again = b ▷ (True ↦ " same"; False ↦ " DIFFERS"); ✗ e ↦ explain_bytes e); ✗ e ↦ explain_bytes e)); ✗ e ↦ explain_bytes e)


Tree = Leaf ℤ ⊎ Node (List Tree)

tree : 𝟙 → Layout Tree
  trust finishes
  _ ↦ layout⟦u8
    0 = Leaf n : varint
    1 = Node items : list ⟨later tree⟩ of u8
  ⟧

Body   = Ping {seq : 0‥0xffff} ⊎ Note {words : Text}
Packet = Packet {kind : Byte, size : Byte, body : Body}

body : ℤ × ℤ → Layout Body
  0, _  ↦ layout⟦Ping seq : u16⟧
  _, n  ↦ layout⟦Note words : text ⟨n⟩⟧

packet : Layout Packet = layout⟦Packet
  kind : u8
  size : u8
  body : ⟨body⟩ (kind, size)
⟧


next : ℤ → ℤ
  n ↦ (n * 1103515245 + 12345) mod 2^31

noise : ℤ × ℤ × List Byte → Array Byte
  0, _, found  ↦ array_of found
  n, r, found  ↦ noise (n - 1) (next r) (byte_from r ∷ found)   when n > 0
  _, _, found  ↦ array_of found

byte_from : ℤ → Byte
  r ↦ r / 65536 mod 5 = 0 ▷ (True ↦ r / 2^20 mod 256; False ↦ r / 2^20 mod 4)

array_of : List Byte → Array Byte
  bs ↦ freeze (filled (array (#bs) 0) bs 0)

filled : (Array Byte)¹ × List Byte × ℤ → (Array Byte)¹
  made, [], _       ↦ made
  made, b ∷ bs, at  ↦ filled (put_at made at b) bs (at + 1)

steady : ℤ × ℤ × ℤ → ℤ
  0, _, read  ↦ read
  n, r, read  ↦ steady (n - 1) (next r) (read + kept b message + kept b packet + kept b point)   when n > 0
      where b = noise (r / 65536 mod 24) r []
  _, _, read  ↦ read

kept : ∀ A. Array Byte × Layout A → ℤ
  b, l ↦ unpack b l ▷ (x ↦ pack x l ▷ (again ↦ again = b ▷ (True ↦ 1; False ↦ -1000000); ✗ _ ↦ -1000000); ✗ _ ↦ 0)

main : Text → Text
  _ ↦ join [
      round (Mixed {small = -2, word = 0xdeadbeef, long = 0x1122334455667788, half = single 1.5, whole = 0.1, yes = True, no = True, label = "hé", count = 3, numbers = [1, 70, 20000], points = [Point 1 2, Point 3 4], title = "end"}) mixed,
      round (Header 4 6 0 24 0xabcd 2 0x1234 64 6 0xbeef [127, 0, 0, 1] [10, 0, 0, 2] [1, 2, 3, 4]) header,
      round (Header 4 7 0 24 0xabcd 2 0x1234 64 6 0xbeef [127, 0, 0, 1] [10, 0, 0, 2] [1, 2, 3, 4]) header,
      round (Hello 0x0303 ["a", "bc"]) message,
      round (Data [1, 2]) message,
      round Bye message,
      round (Other 200 [9]) message,
      round (Other 2 [9]) message,
      unpack [1, 0, 0, 5, 3, 3, 0, 9, 1] message ▷ (_ ↦ "?"; ✗ e ↦ explain_bytes e),
      unpack [1, 0, 0, 5, 3, 3, 0] message ▷ (_ ↦ "?"; ✗ e ↦ explain_bytes e),
      unpack (pack (Node [Leaf 5, Node [], Node [Leaf 300]]) (tree ())) (tree ()) ▷ (t ↦ t = Node [Leaf 5, Node [], Node [Leaf 300]] ▷ (True ↦ "same"; False ↦ "DIFFERS"); ✗ e ↦ explain_bytes e),
      unpack [1, 2, 104, 105] packet ▷ (p ↦ p.body ▷ (Note w ↦ w; _ ↦ "?"); ✗ e ↦ explain_bytes e),
      pack (Packet 0 0 (Note "x")) packet ▷ (_ ↦ "?"; ✗ e ↦ explain_bytes e),
      steady 20000 7 0 > 500 ▷ (True ↦ "steady"; False ↦ "DIFFERS")] "\\n"
`;

const answers = [
  "504bfeffffefbeadde11223344556677883fc000009a9999999999b93f8b68c3a90000000303000100464e200102030403656e64 same",
  "46000018abcd52344006beef7f0000010a00000201020304 same",
  "[BAD_BYTES]: 8 bytes belong here, not 4, at byte 0\n",
  "01000009030300050161026263 same",
  "020000020102 same",
  "03000000 same",
  "c800000109 same",
  "[BAD_BYTES]: 2 is the number of another case, at byte 0\n",
  "[BAD_BYTES]: 8 bytes more than the length says are needed, at byte 9\n",
  "[BAD_BYTES]: at least 2 more bytes are needed\n",
  "same",
  "hi",
  "[BAD_BYTES]: this layout has no form for the tag of this value, at byte 0\n",
  "steady",
].join("\n");

test.each(["debug", "release"])("one layout writes and reads the same bytes, and damaged bytes are only refused, in %s", (profile) => {
  const root = write_files({ "layouts.heron": source });
  expect(run(compiler(), "", "run", `--profile=${profile}`, `${root}/layouts.heron`)).toMatchObject({ status: 0, stdout: answers });
});

test.each([
  ["Byte", "n : u9", "the bits before this do not fill whole bytes, because 7 are missing"],
  ["Byte", "n : u16", "this is ℤ, and nothing here shows that it is 0‥255"],
  ["0‥9, m : List (0‥0xffff)", "n : u8, m : list u16 of quic_int", "this is 0‥255, and nothing here shows that it is 0‥9"],
  ["Byte", "m : u8", "`A` has no field `m`"],
  ["Byte, m : Byte", "n : u8", "`A` also needs the field `m`"],
  ["Byte", "n : u8, n : u8", "the field `n` is here twice"],
  ["Byte", "_ : u2 = 9, n : u6", "9 does not fit in 2 bits"],
  ["Byte", "n : u8 = 3", "a number that always stands here is no field, so its name is `_`"],
  ["Byte, m : Byte", "n : u4, m : u8 little, _ : u4 = 0", "a little-endian number has to start at a whole byte"],
  ["Array Byte", "n : bytes k", "no field called `k` stands before this"],
  ["Array Byte", "n : bytes in u7", "a length or a count is a whole number of whole bytes, such as `u16`"],
])("a field of type %s cannot be laid out as %s", (type, form, message) => {
  expect(problems(`use std/format/layout\n\nA = A {n : ${type}}\n\na : Layout A = layout⟦A ${form}⟧\n`)).toEqual([message]);
});

test("a field is shown to fit however many bytes stand next to it", () => {
  const next = "x".repeat(80);
  expect(problems(`use std/format/layout\n\nA = A {n : 0‥3}\n\na : Layout A = layout⟦A n : u2, _ : u6 = 0, _ : "${next}"⟧\n`)).toEqual([]);
});
