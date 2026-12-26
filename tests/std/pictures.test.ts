import { describe, expect, test } from "vitest";
import { asked, built, damaged, profiles } from "./built.ts";

const program = `use std/format/png as png
use std/format/picture (Picture)
use std/hash/crc32 as crc32
use std/compress/output
use std/encoding/hex
use std/text/text (split)

main : Text → Text
  t ↦ join (map (split t "\\n") answered) "\\n"

answered : Text → Text
  line ↦ split line " " ▷ ([name, a] ↦ from_hex a ▷ (b ↦ told name b ▷ (x ↦ x; ✗ _ ↦ "refused"); ✗ _ ↦ "?"); _ ↦ "?")

told : Text × Array Byte → Text ✗ BadPack
  "png", b ↦ png.decode b 100000 ▷ (p ↦ shown p ⧺ ";" ⧺ shown (png.decode (png.encode p) 100000))
  _, _ ↦ "?"

shown : Picture → Text
  p ↦ join [decimal p.width, decimal p.height, decimal p.channels, decimal (residue (crc32.digest p.pixels))] " "
`;

const pictures: ReadonlyArray<readonly [string, string, string, string]> = [
  ["png", "a woven palette", "iVBORw0KGgoAAAANSUhEUgAAABwAAAAIAQMAAAGngz3MAAAAA3RFWHRhAGLcSaI7AAAAA1BMVEUn+y/G4WiQAAAAGUlEQVR4nGNhYGJgYGAGYhYIxQASYAEjMIDRUFkALDrR8gAAAARJREFUBBQAIqsOOhgAAAAASUVORK5CYII=", "28 8 3 2295656192"],
  ["png", "grey", "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAPCAAAAAD8YdHvAAAAAnRSTlMAG/z2BNQAAACRSURBVHicAYcAeP8C7C8/TP8RGKkDFkxf8xCZfZECZnktEJnE+vQCVPkqKsyexLwAQD9LF5gO7NoCIvmL6pvLSkoErDwo34PROBgEOOSpN7XEO18EKoyvjn040GAAsibY4AgMhw0DILy5TSKXyz8EOC5dAx4353sCcVg3Ouk2FLQAPs43vy+Nl+ICz7aRyFDU/qYC5zkkmrqsAAAAAUlEQVSg/u7eAAAAAABJRU5ErkJggg==", "8 15 2 1360608040"],
  ["png", "colours", "iVBORw0KGgoAAAANSUhEUgAAAAwAAAAMCAIAAADZF8uwAAAABnRSTlMA9ADLAFLLjbh1AAABg0lEQVR4nAG8AUP+Amvy1CL/afiUmulZcpbvkovR84/WkwjvwsE3r7h+VBUMu0WA+AQm30RKUIzoj24U8AZQZJ2WmshzsQcHD8wmd3z61DrZCJKvQIoD7E7cLQV+yC9U2oMxy2ZmJh6VCQTgRJGfMm4ttPEyfyfrvGnRBBbjXc/FgolXMjtlAHJvKvQuwujUGgB+bQs3t25y7IPTrD/+GAK2kNR8f+xBkCKnnEdNZZfvaNtRNN5Nubs/ntaP9/q+aRXxkhMBtR7DDCIOWzeisnJnrWJljJj9u6ifXIufY4PcKo7wHOjI1PogA3SC/SCj64z7+6yVqjiF+GI0UJw378nKfq2k5MIhQjfbaHQg/gNxHS3bXJtx0nvOecEnVX2eYH/bT3dgAbmsbsAYek18Q04tqv4CJ9gbKge/IJGYoYI/FE/EkpvZV3hlnf3YfSyRp61/fn9KR3QrAVK3Z9wr/7dKSi9XxWbGvj6NMmHoy/VZBiVUATQr6SIaJ3xo1gBJcM+wnZ1NoI7XLq46AAAARElEQVQXTYpm9z/kAVxsbaqcdLiH1yoa9dWgjpOLP64AkxyxILFXKYi/CmVRFJfHJXv6OHwqA8S75NaYRXU89nNwMt/tiUvZsgSE/eUAAAAASUVORK5CYII=", "12 12 4 2998069021"],
  ["png", "woven colours with clearness", "iVBORw0KGgoAAAANSUhEUgAAABcAAAAEEAYAAAFC/0hAAAAAaElEQVR4nNWROw8BURCFv/vALou1HhFEEGEjJJLdRiLRKBUK//+3OI1bK9zCNGfOzJzJmYzhEwk5U1YB8UozkUx0y5kRJVeeDqtWU80Gbfoqt+gxZkFKwVyjHSasOdJlxp7aB0EktBilTsSJpvI5yvYAAAApSURBVDL8pTPNLDnpqAEbKu4M2XHhIc2BGy8TFv7YsQ+O/wxt7F/GwjfDeQ0yO4l8CAAAAABJRU5ErkJggg==", "23 4 4 1733164079"],
];

describe.each(profiles)("pictures in a %s build", (profile) => {
  test("pictures from other programs have the right pixels, and keep them when they are written here", () => {
    const found = asked(built(program, profile), pictures.map(([name, , content]) => [name, Buffer.from(content, "base64")]));
    expect(found.map((line) => line.split(";")[0])).toEqual(pictures.map(([, , , wanted]) => wanted));
    expect(found.filter((_, at) => pictures[at]?.[0] !== "jpeg").every((line) => line.split(";")[0] === line.split(";")[1])).toBe(true);
  });

  test("damaged pictures are refused or read, and never stop the program", () => {
    const questions = pictures.flatMap(([name, , content]) => damaged(Buffer.from(content, "base64")).map((part) => [name, part] as const));
    expect(asked(built(program, profile), questions)).toHaveLength(questions.length);
  });
});
