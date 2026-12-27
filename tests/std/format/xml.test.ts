import { describe, expect, test } from "vitest";
import { asked, type Cases } from "./asked.ts";
import { profiles, ran } from "./ran.ts";

const source = `use std/format/xml (read_xml, xml_text, with_namespaces, BadXml)
use std/format/scan
use std/text/text (split)

main : Text → Text
  t ↦ join (map (split t "\\u{1}") answered) "\\u{1}"

answered : Text → Text
  t ↦ read_xml t ▷ (x ↦ (xml_text x ▷ (made ↦ made; ✗ BadXml why ↦ why)) ⧺ (with_namespaces x ▷ (_ ↦ ""; ✗ BadXml why ↦ " " ⧺ why)); ✗ BadText {line, column, reason} ↦ decimal line ⧺ ":" ⧺ decimal column ⧺ " " ⧺ reason)
`;

const orders = `use std/format/xml (decode, encode, BadXml)
use std/format/plain
use std/format/scan

Order = Order {id : ℤ, paid : Bool, line : List Line, note : Maybe Text, tag : List Text}
Line  = Line {name : Text, price : F64, text : Text}

main : Text → Text
  t ↦ (t ▷ order) ▷ (o ↦ encode o "order" shape ▷ (made ↦ made ⧺ "\\n" ⧺ again made; ✗ BadXml why ↦ why); ✗ BadText {reason} ↦ reason; ✗ Unfit path why ↦ join path "." ⧺ " " ⧺ why)

order : Text → Order ✗ BadText ⊎ Unfit
  t ↦ decode t shape

again : Text → Text
  made ↦ order made ▷ (o ↦ encode o "order" shape ▷ (made ↦ made; ✗ BadXml why ↦ why); ✗ _ ↦ "not read")
`;

const cases: Cases = [
  ["<?xml version='1.0'?><!-- x --><a b='1&#10;2' c=\"&lt;'\">x &amp; <![CDATA[<y>]]>\r\n<d></d></a>", '<a b="1&#10;2" c="&lt;\'">x &amp; &lt;y&gt;\n<d/></a>'],
  ['<!DOCTYPE a [<!ENTITY e "<b>&#38;amp;</b>"><!ATTLIST a k NMTOKENS " x  y ">]><a>&e;&e;</a>', '<a k="x y"><b>&amp;</b><b>&amp;</b></a>'],
  ["<a><b></a></b>", "1:7 `</b>` is needed here"],
  ["<a>\n<b x='1' x='2'/></a>", "2:10 `x` is already given"],
  ['<!DOCTYPE a [<!ENTITY e SYSTEM "file:///etc/passwd">]><a>&e;</a>', "1:58 `&e;` stands for another file, which is not read"],
  ['<!DOCTYPE a [<!ENTITY e "</a><a>">]><a>&e;</a>', "1:40 an element cannot end inside another name than it starts in"],
  ['<!DOCTYPE a [<!ENTITY e "&f;"><!ENTITY f "&e;">]><a>&e;</a>', "1:53 `&e;` holds itself"],
  ["<a/><b/>", "1:5 nothing else can stand outside of the one element"],
  ['<n:a xmlns:n="u"><m:b/></n:a>', '<n:a xmlns:n="u"><m:b/></n:a> `m` stands for no namespace here'],
];

const bomb = `<!DOCTYPE a [<!ENTITY e0 "xxxxxxxxxx">${Array.from({ length: 30 }, (_, at) => `<!ENTITY e${at + 1} "${`&e${at};`.repeat(10)}">`).join("")}]>\n<a>&e30;</a>`;

describe.each(profiles)("XML in a %s build", (profile) => {
  test("reads elements, entities and defaults, and shows what is wrong where", () => asked(profile, source, cases));

  test("refuses a short text that stands for billions of characters", () =>
    asked(profile, source, [[bomb, "2:4 the names in this text stand for more than 10000000 characters"]]));

  test("fits attributes, repeated elements and loose text into a type, and back", () => {
    const text = '<o:order id="7"><paid>true</paid><line name="pen" price="1.5">blue</line><tag>x</tag><line name="ink" price="2">red</line></o:order>';
    const written = "<order><id>7</id><paid>true</paid><line><name>pen</name><price>1.5</price><text>blue</text></line><line><name>ink</name><price>2.0</price><text>red</text></line><tag>x</tag></order>";
    expect(ran(profile, orders, text)).toBe(`${written}\n${written}`);
    expect(ran(profile, orders, '<order id="x"><paid>true</paid></order>')).toBe("id a whole number is needed here");
  });
});
