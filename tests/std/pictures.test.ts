import { describe, expect, test } from "vitest";
import { asked, built, damaged, profiles } from "./built.ts";

const program = `use std/format/png as png
use std/format/jpeg as jpeg
use std/format/gif as gif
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
  "jpeg", b ↦ jpeg.decode b 100000 ▷ (p ↦ shown p ⧺ ";" ⧺ shown (jpeg.decode (jpeg.encode_with p 100 False) 100000))
  "gif", b ↦ gif.decode b 100000 ▷ (p ↦ shown p ⧺ ";" ⧺ shown (gif.decode (gif.encode p) 100000))
  _, _ ↦ "?"

shown : Picture → Text
  p ↦ join [decimal p.width, decimal p.height, decimal p.channels, decimal (residue (crc32.digest p.pixels))] " "
`;

const pictures: ReadonlyArray<readonly [string, string, string, string]> = [
  ["png", "a woven palette", "iVBORw0KGgoAAAANSUhEUgAAABwAAAAIAQMAAAGngz3MAAAAA3RFWHRhAGLcSaI7AAAAA1BMVEUn+y/G4WiQAAAAGUlEQVR4nGNhYGJgYGAGYhYIxQASYAEjMIDRUFkALDrR8gAAAARJREFUBBQAIqsOOhgAAAAASUVORK5CYII=", "28 8 3 2295656192"],
  ["png", "grey", "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAPCAAAAAD8YdHvAAAAAnRSTlMAG/z2BNQAAACRSURBVHicAYcAeP8C7C8/TP8RGKkDFkxf8xCZfZECZnktEJnE+vQCVPkqKsyexLwAQD9LF5gO7NoCIvmL6pvLSkoErDwo34PROBgEOOSpN7XEO18EKoyvjn040GAAsibY4AgMhw0DILy5TSKXyz8EOC5dAx4353sCcVg3Ouk2FLQAPs43vy+Nl+ICz7aRyFDU/qYC5zkkmrqsAAAAAUlEQVSg/u7eAAAAAABJRU5ErkJggg==", "8 15 2 1360608040"],
  ["png", "colours", "iVBORw0KGgoAAAANSUhEUgAAAAwAAAAMCAIAAADZF8uwAAAABnRSTlMA9ADLAFLLjbh1AAABg0lEQVR4nAG8AUP+Amvy1CL/afiUmulZcpbvkovR84/WkwjvwsE3r7h+VBUMu0WA+AQm30RKUIzoj24U8AZQZJ2WmshzsQcHD8wmd3z61DrZCJKvQIoD7E7cLQV+yC9U2oMxy2ZmJh6VCQTgRJGfMm4ttPEyfyfrvGnRBBbjXc/FgolXMjtlAHJvKvQuwujUGgB+bQs3t25y7IPTrD/+GAK2kNR8f+xBkCKnnEdNZZfvaNtRNN5Nubs/ntaP9/q+aRXxkhMBtR7DDCIOWzeisnJnrWJljJj9u6ifXIufY4PcKo7wHOjI1PogA3SC/SCj64z7+6yVqjiF+GI0UJw378nKfq2k5MIhQjfbaHQg/gNxHS3bXJtx0nvOecEnVX2eYH/bT3dgAbmsbsAYek18Q04tqv4CJ9gbKge/IJGYoYI/FE/EkpvZV3hlnf3YfSyRp61/fn9KR3QrAVK3Z9wr/7dKSi9XxWbGvj6NMmHoy/VZBiVUATQr6SIaJ3xo1gBJcM+wnZ1NoI7XLq46AAAARElEQVQXTYpm9z/kAVxsbaqcdLiH1yoa9dWgjpOLP64AkxyxILFXKYi/CmVRFJfHJXv6OHwqA8S75NaYRXU89nNwMt/tiUvZsgSE/eUAAAAASUVORK5CYII=", "12 12 4 2998069021"],
  ["png", "woven colours with clearness", "iVBORw0KGgoAAAANSUhEUgAAABcAAAAEEAYAAAFC/0hAAAAAaElEQVR4nNWROw8BURCFv/vALou1HhFEEGEjJJLdRiLRKBUK//+3OI1bK9zCNGfOzJzJmYzhEwk5U1YB8UozkUx0y5kRJVeeDqtWU80Gbfoqt+gxZkFKwVyjHSasOdJlxp7aB0EktBilTsSJpvI5yvYAAAApSURBVDL8pTPNLDnpqAEbKu4M2XHhIc2BGy8TFv7YsQ+O/wxt7F/GwjfDeQ0yO4l8CAAAAABJRU5ErkJggg==", "23 4 4 1733164079"],
  ["jpeg", "a plain picture", "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAAlAC0DASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDnbSPaoqxI+BUanatQSSZNcv1Xmdz6TMq6o0+VEgJZq19PhyRxWXaR7mFdLp8OAOK58TR5VY+Ww9J1anMzStUCqKmaTBqPIVageT5q8n6rzO5pmGIVKKijhpZMCokyzVE75NW7KPcwr9BeG5Y3OnMKzrVeVGrp0GcHFdDbqEUVnWEW1RWiW2rXj16PNI3pwVCldiyyVEMnmo2fc1WYIspmsvq3Kj5DH1nWqWR5zH8z81u6dGOKKK+yxKXKfSYdXq6nQwABOKSVzRRXj8q5jfNG1T0GRDc/NbdpGvlUUVjiErHyWHSc3c//2Q==", "45 37 3 1402351662"],
  ["jpeg", "a stepwise picture", "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wgARCAAlAC0DASEAAhEBAxEB/8QAGAAAAwEBAAAAAAAAAAAAAAAAAwQFAgD/xAAZAQADAQEBAAAAAAAAAAAAAAADBAUBAgD/3QAEAAP/2gAMAwEAAhADEAAAAZxFao3OYtHaTH//0EB4+SkFBrCw/wD/0ZmWDO0Vfdkcv//Sjmo7SZRYGTIf/9OK/W2hyZcvcR//xAAaEAEBAAMBAQAAAAAAAAAAAAABAAIDEBEh/9oACAEBAAEFAsSef//Q1lje3//RlsS//9LWc9v/015rL//Uxl5//9WwLAv/1uBf/9ctZF//0GLE+f/EABwRAAIBBQEAAAAAAAAAAAAAAAACAQMEESEiEv/aAAgBAwEBPwGtPlCOnKs+YP/QvG0UV2XbH//Ru2zJSjEF02WP/9Kp05PKFTpj/9NNsXM4UTcn/8QAGhEAAwEBAQEAAAAAAAAAAAAAAAECIQMREv/aAAgBAgEBPwFzpawc6f/QUnVCk//R+TqhSf/Sc4VOjk//0+iw806I/8QAFBABAAAAAAAAAAAAAAAAAAAAEP/aAAgBAQAGPwJ//9B//9F//9J//9N//9R//9V//9Z//9d//9B//8QAGRABAQEBAQEAAAAAAAAAAAAAAQARIRAx/9oACAEBAAE/IciV9b//0JOEz//ROHhs3//Sn4T1f//Tg6+P/9QYen//1VtGyL//1twl1uV//9fp8Pm//9BXTFP/2gAMAwEAAgADAAAAEDvv/9BGr//RuJ//0opf/9O6v//EABkRAAMBAQEAAAAAAAAAAAAAAAABESEQMf/aAAgBAwEBPxABNCKj/9CMFqI4f//RwTdMw//SfhGqf//TX1GRQlWz/8QAGBEAAwEBAAAAAAAAAAAAAAAAAAERIRD/2gAIAQIBAT8QoJio/9DUy4//0VKKsij/0pCwkj//00ISwhI//8QAGhAAAwEBAQEAAAAAAAAAAAAAAAERIRAxQf/aAAgBAQABPxCQRQmw/9CjWCUEGf/RYKMkH//SglhVwn//05IsLxw//9RCuSr0/9W7JBMP/9Z8CXs//9f6RWCpZP/QeL68n//Z", "45 37 3 2111332952"],
  ["gif", "a small file", "R0lGODlhEAAmAIIAAM8VLTwuzd6VChhVbp96QyixvAgdc2TjhCH5BAwZAQAALAAAHgAJAAQAQAMWOFMUZceAc0QQswhRuhEH0AyBMQBcAgA7", "16 38 4 1608491111"],
  ["gif", "another file", "R0lGODlhBgAlAAAAACH/C05FVFNDQVBFMi4wAwEGDAAh+QQILQAAACwAAAcABgAQAME0zIVHkuoOOvHkIpYCHYSDMnshPwxAYaYHFzvWieZQmKcMWaRJUQMK4lMAADs=", "6 37 4 1639995872"],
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
