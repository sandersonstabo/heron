import { expect, test } from "vitest";
import { build_text, run } from "../../heron.ts";

test("lossy UTF-8 preserves valid sequences and replaces each maximal ill-formed subpart once", () => {
  const decode = build_text(
    `use std/data/bytes (lossy_text)

main : List Text → Task 𝟙 needs input_bytes, print
  _ ⇒
    content ← () @ input_bytes
    ⇒ lossy_text content @ print
`,
    "build",
  );
  const pairs = Buffer.alloc(3 * 65536);
  for (let pair = 0; pair < 65536; pair++) pairs.writeUInt16BE(pair, 3 * pair);
  const edges = [0x7f, 0x80, 0x8f, 0x90, 0x9f, 0xa0, 0xbf, 0xc0];
  const prefixes = [0xe0, 0xe1, 0xed, 0xef, 0xf0, 0xf1, 0xf4, 0xf5];
  const bounds = Buffer.from(prefixes.flatMap((a) => edges.flatMap((b) => edges.flatMap((c) => edges.flatMap((d) => [a, b, c, d, 0])))));
  const offsets = Buffer.concat(
    Array.from({ length: 32 }, (_, i) =>
      Buffer.concat([Buffer.alloc(i, 97), Buffer.from("é中🎵"), Buffer.from([255, 0xe0, 0xa0, 0x61, 0xf4, 0x90]), Buffer.alloc(32 - i, 0)]),
    ),
  );
  const decoder = new TextDecoder("utf-8", { ignoreBOM: true });
  for (const input of [Buffer.alloc(0), Buffer.from("\uFEFFaé🎵"), pairs, bounds, offsets, Buffer.alloc(65537, 255), Buffer.from([0x61, 0xf0, 0x90, 0x80])]) {
    const { status, bytes } = run(decode, input);
    expect(status).toBe(0);
    expect(bytes.equals(Buffer.from(decoder.decode(input)))).toBe(true);
  }
});
