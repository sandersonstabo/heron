import { deflateSync, crc32 } from "node:zlib";
import { describe, expect, test } from "vitest";
import { asked, built, damaged, profiles } from "./built.ts";

const program = `use std/format/png as png
use std/format/jpeg as jpeg
use std/format/gif as gif
use std/format/webp as webp
use std/format/picture (Picture, raster, with_channels)
use std/format/scaling (averaged, resized, turned)
use std/format/orientation (orientation_of)
use std/hash/crc32 as crc32
use std/compress/output
use std/encoding/hex
use std/text/text (split)
use std/data/list (try_map)

main : Text → Text
  t ↦ join (map (split t "\\n") answered) "\\n"

answered : Text → Text
  line ↦ split line " " ▷ ([name, a] ↦ from_hex a ▷ (b ↦ told name b ▷ (x ↦ x; ✗ _ ↦ "refused"); ✗ _ ↦ "?"); _ ↦ "?")

told : Text × Array Byte → Text ✗ BadPack
  "png", b ↦ png.decode b 100000 ▷ (p ↦ shown p ⧺ ";" ⧺ shown (png.decode (png.encode p) 100000))
  "jpeg", b ↦ jpeg.decode b 100000 ▷ (p ↦ shown p ⧺ ";" ⧺ shown (jpeg.decode (jpeg.encode_with p 100 jpeg.FullChroma) 100000))
  "gif", b ↦ gif.decode b 100000 ▷ (p ↦ shown p ⧺ ";" ⧺ shown (gif.decode (gif.encode p) 100000))
  "webp", b ↦ webp.decode b 100000 ▷ (p ↦ (webp.size_of b = ((raster p).width, (raster p).height) ▷ (True ↦ ""; False ↦ "wrong size ")) ⧺ shown p ⧺ ";" ⧺ shown (webp.decode (webp.encode p) 100000))
  "lossy", b ↦ png.decode b 100000 ▷ (p ↦ join (try_map [10, 60, 95] (quality ↦ lossy (with_channels p 4) (webp.encode_with p quality))) " ")
  "averaged", b ↦ shown (averaged (png.decode b 100000) 5 3)
  "turned", b ↦ png.decode b 100000 ▷ (p ↦ join (try_map [1, 2, 3, 4, 5, 6, 7, 8] (how ↦ shown (turned p how))) ";")
  "resized", b ↦ png.decode b 100000 ▷ (p ↦ join [shown (resized p 1 1), shown (resized p 7 5), shown (resized p 40 30)] ";")
  "orientation", b ↦ decimal (orientation_of b)
  _, _ ↦ "?"

lossy : Picture × Array Byte → Text ✗ BadPack
  p, b ↦ (raster p, raster (with_channels (webp.decode b 100000) 4)) ▷ (old, new ↦
    decimal (apart old.pixels new.pixels 0 0) ⧺ "/" ⧺ decimal (clear_apart old.pixels new.pixels 3 0))

apart : Array Byte × Array Byte × ℤ × ℤ → ℤ
  a, _, at, sum ↦ sum * 4 / (#a * 3 + 1)   when at ≥ #a
  a, b, at, sum ↦ apart a b (at + 1) (at mod 4 = 3 ▷ (True ↦ sum; False ↦ sum + (item_at a at - item_at b at)^2))

clear_apart : Array Byte × Array Byte × ℤ × ℤ → ℤ
  a, _, at, sum ↦ sum   when at ≥ #a
  a, b, at, sum ↦ clear_apart a b (at + 4) (sum + (item_at a at - item_at b at)^2)

shown : Picture → Text
  p ↦ raster p ▷ (p ↦ join [decimal p.width, decimal p.height, decimal p.channels, decimal (residue (crc32.digest p.pixels))] " ")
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
  ["webp", "lossless colours", "UklGRt4BAABXRUJQVlA4TNIBAAAvJIAFAM01IaL/sYgw07ZNug1AIJQ/xh39D87HCi2MR25t7W3kIEGT6L8OJMBsG5tj5aXoVcAKOLHsk7cMZUf5L/MnTiwAIJ1v48h2wpycnJhs3cK2t4e2bdt0FeBP9Go+6YlaYgKK8CrX78pWqSpRRapA9Vt9Va/VU3Vf3VRX1WV11pc678PruutxvfX1XYWreI/uVr7z+Xy30lWyQtORAR2ednSgdmja5alCpqjQ1UGbWmg6cjOdpBfTkwALaCMLBW6gAGpeTBUGiQXQer4IcFNxetFUUcaF0lq+ANQOH455cWRQ6MoYW81CAqDpMXhJUzm5mLaq/wVVPDRzzzQVVBag2IoWnAgCBdjcUZH5QkBbwTcBnICu3CCCsABUW9qCAjERXHCAEuhiqraUBQF0Ii7RAyBg4tCifmAq6BKEjbFr41S2iAUCRAVciAIdvYgFKI7NbwEAHJQFMEDXDplqZnO8xim4I2NExHe2iUOzLX8iAkDpykTScQEcIuBqkOUHc11AoMIChE0F9vazfDnBhEh1MVUP0b29LR8AQVhEgOg+Q83NPdvD8mYQ2QEilMXUQX1qu1peBKC4IGLYiStkuqft/MsTRlkCEcFiVJzvaTt9", "37 23 3 998708765"],
  ["webp", "lossless with few colours", "UklGRsoAAABXRUJQVlA4TL4AAAAvJIAFAF8gEEjiHHBmgmybAp5zBAcUCCRxDjjn/Ac6ggThDCNzhMFVbdtxUmbIHzhoLDAKCDjAQVcsVACjBSykCroij/uehnsj+s/Abds4bHcI/knkbitFsvmR5FgZIgWmqHII8G0jGzA6oqsE26harWsowS5gRLB4ioJZUAW4OAaEC00rYKNK0PO81+Mr6c6kLktL8AVXNO+5d2X0b5DAbY6L0SG7yCxpbhaUgbPIdJo7fTGtOTbKAk7vk6BF", "37 23 3 2334920457"],
  ["webp", "lossy colours", "UklGRsIAAABXRUJQVlA4ILYAAABwBwCdASolABcAPqVEmkmmJCKhNUgAwBSJbACdMoRwN6h5glYa1MZkEJfhU/23bITM/TEY8kh18xfiq/4ysk1VuX6j2AD+8X9PYwQrf+JShMDPGf/PafEM7Nm/l6GqWPUCgBw7XZG0N44JL8NM7uNr579he4MB0v44ayUOk6y/gTum+HGqzC17jgwz8GPLXZcvdtqWDiOlNL8HKrwZtW1HyD8dVF4JoA5RThzikByab/rPOAAAAA==", "37 23 3 323042253"],
  ["webp", "lossy colours with clearness", "UklGRjIBAABXRUJQVlA4WAoAAAAQAAAAJAAAFgAAQUxQSGEAAAARP6CgbRQ4diJeQCgREbD2yAej2LbasGINEkACSCiJgeaAferzP/QiIKL/BtK2yR2sV0EY50JKpbWxdtt372kTYC25Ea4AkTXrjiELibO7K4W5DNyjZtuqAjWdWmp2egMKAFZQOCCqAAAA8AUAnQEqJQAXAD7dXKRNqKUjojVIARAbiWxocEYWIfn327zBKlAaJDqFyqdDLVTR7P/OjFwIY2AA/ul7JPWVqp3Q0ND3BNRjf/5KJXzz/6kIPAqlmReDQfonT7AJnQVwhbnzW9BwoCxVq0u/OcVul9YlTcRqxO669SQSy5Svsq00PremNYFnXf6f+JyrhOFicl3nQJ8i4fczXBTiQ8imaJAb/mDog5IcAAA=", "37 23 4 3357823019"],
  ["webp", "a moving picture", "UklGRsAFAABXRUJQVlA4WAoAAAASAAAAJAAAFgAAQU5JTQYAAAAAAAAAAABBTk1G1AIAAAAAAAAAACQAABYAAGQAAAJWUDhMuwIAAC8kgAUQDXUhov8BR20jCZI/4Y95r7tHBwGCbNtpmyemxFp51xnmfrFkIUFi5f9ci6xIAhCgWmauCu4WgBAEcNcs7gQghL1Pdy3DwG3bOLvcyzUQrZ+ABvq7tut4+cte8sI1rnr9X5/red2uy3W+TtfpOl/X63G9rt+Vr37tF7/05a7DtV3bFa94Ha9wuYMIdDwOFgoCDMBER0VGAoFAIGQUVHQsAAwCGhYOHh4BAR4OFhoID0/+MkeCA5joaCjISCD8gzx3Xrd1X+/1/7IFQEDBwMIjIDAXAwWEh4WBIn7Ns2Oio6IggbzvtE5DyMhoGJieamsu9goNAwePgANLSSA8LDQkOEDl+p2GgoTkMwIhIdFtKhoGdgACymPmDY6tLDQUBBAWBgoCwI6BTs/rfpLve17DwALAiY+GdVt4ZxZ9On7I0hmT/O6yURkVDRM7GCSJsXDwLts+GF1+CA0FAWBhsHaZ+e5TMTABcOJjYPn6x0OCAUBoSE7E7Nxl3aeiYwJgkCQ3nhXBQIEDWEBmnYGGgozkPwKBkJBR6LV+swAI4qNh4RAQEJwWPxklwLBjAvmDX3WNvfmNXwfy4oeQkOk+DRMLgCCxza+4qzoQjMVvdPiNh4Qmu8J4BBxo24oYVYEAFjoaCp9nRQy/UQ6ethVX3PDb6FQgdgx0FGYeGez8fxmFXtv8VkTb2sY5yN1FB/mN/fTNb73FCfDkP8jeh25VXAJicHf56YPf9y5+icNYKgNZ/IaNYvTyOy9rJ3MUOI2rnoGGigwCMhGbn2ay398Pv/XXcTZytyL6Xq+Tkeh8kBe/PmeZrf75nIPiBHg4K/n78VsV73adDwFZ/EY1TCzAYvslLvM7Fh6BtgmWi9fxCrf5TcUlOh3kwa/vLX6MpcJ1vOIVT+DyGw8CgYA8+c2BWufg8lsV73QIBABBTk1GuAIAAAAAAAAAACQAABYAAGQAAAJWUDhMoAIAAC8kgAUQDXUhov8BR20jCZI/4Y95tnvmDgLESLbbNg+RwP8M/ZfgypicbWRAJNK2uX9XV1UwIqu2AAKQ7pzzqoytAIwwAWxmMRYBNsB+8tNmGQdu20bSXt453ADl7idgA729zmqv9uqojuquPqrv6r/KVatQqWqqqJqrtdqqrVqrpaLKVaYS1ahqFarf6rO6q6vaq6PaCwaBwGAQCB4TLDQEgIGGgoSIgICAgIiMioYBQEDDYIIH0VEYDAwHAoPBYHh4WPouCsALHRXFq3xEL1vTmrbWRSRkVHS8AEgYTHDwYObBg8CYwSB4OFgoSMD7ehJRkBERaI3gRVta09yGgoaBBwIKBg4eREd1FIwJnh0cJvoq0mfAg4GKjISISGsERCTP43ZUNCZYOHovDAaGhWNeE6zvNCSAgY6KjMS6LHmMO1jRf81lmBm3XpzfJhgoAA86KlNpi4CIhOw214mGF72KhIbFBA8G5uzc41SfoZmKgsz1UtDQ8QBQTAVmeo8JFAQedDTmMa/mThQ0DAASGhYOBAwBDcO6jP3H8HD0ERqSmbBfIpLLqItvwgqYtXN/SLbkxFMS5iB8px6SNEuyKRIiAv5py0sSZpZluSW7w0JB8sVIfqdO5ZKEMZide0kykJRySQoIfLElYU5v7RwPMtjZ/5HsPX3kJSk4aas7YFQG4ZbsCMcluX+FbSUhozD3w6gMwpZsDwbD0x0TL0mBWxJG5kZARjv7/UtSdCAgINBaIjIjCXN6G6Gf4kEmO/u+KixbUrYjMTe31poAI7KiWiOJzHb0GYNAdGVLajYy9f035utIwsyyqbokscX2aq+O3o0kZb1UteqpUxlJgSUJIyLSXOfySxJbQta6qrv6rEtyh4SCBswsp/GHJPCSbCkZFQ==", "37 23 4 3076858886"],
];

const wide = 37;
const high = 23;

const drawn = (channels: 3 | 4) => {
  const rows = Array.from({ length: high }, (_, y) =>
    Buffer.from([0, ...Array.from({ length: wide }, (_, x) => [x * 6, y * 9, (x * y) >> 2, x * 5].slice(0, channels)).flat()]));
  const part = (name: string, content: Buffer) => {
    const body = Buffer.concat([Buffer.from(name), content]);
    const size = Buffer.alloc(4);
    const sum = Buffer.alloc(4);
    size.writeUInt32BE(content.length);
    sum.writeUInt32BE(crc32(body));
    return Buffer.concat([size, body, sum]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(wide, 0);
  head.writeUInt32BE(high, 4);
  head.set([8, channels === 3 ? 2 : 6], 8);
  return Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), part("IHDR", head), part("IDAT", deflateSync(Buffer.concat(rows))), part("IEND", Buffer.alloc(0))]);
};

const noted = (how: number, low: boolean) => {
  const note = Buffer.alloc(26);
  const put = (value: number, at: number, size: number) => low ? note.writeUIntLE(value, at, size) : note.writeUIntBE(value, at, size);
  note.write(low ? "II" : "MM");
  put(42, 2, 2);
  put(8, 4, 4);
  put(1, 8, 2);
  put(0x112, 10, 2);
  put(3, 12, 2);
  put(1, 14, 4);
  put(how, 18, 2);
  return Buffer.concat([Buffer.from("ffd8ffe10022", "hex"), Buffer.from("Exif\0\0"), note, Buffer.from("ffd9", "hex")]);
};

describe.each(profiles)("pictures in a %s build", (profile) => {
  test("pictures from other programs have the right pixels, and keep them when they are written here", () => {
    const found = asked(built(program, profile), pictures.map(([name, , content]) => [name, Buffer.from(content, "base64")]));
    expect(found.map((line) => line.split(";")[0])).toEqual(pictures.map(([, , , wanted]) => wanted));
    expect(found.filter((_, at) => pictures[at]?.[0] !== "jpeg").every((line) => line.split(";")[0] === line.split(";")[1])).toBe(true);
  });

  test("lossy WebP gets closer with more quality and keeps clearness exactly", () => {
    const found = asked(built(program, profile), [["lossy", drawn(3)], ["lossy", drawn(4)]]);
    for (const line of found) {
      const [rough, fair, fine] = line.split(" ").map((part) => part.split("/").map(Number));
      expect([rough?.[1], fair?.[1], fine?.[1]]).toEqual([0, 0, 0]);
      expect(rough?.[0]).toBeGreaterThan(fair?.[0] ?? 0);
      expect(fair?.[0]).toBeGreaterThan(fine?.[0] ?? 0);
      expect(fine?.[0]).toBeLessThan(40);
    }
  });

  test("pictures get other sizes and turn as the Rust image library does it", () => {
    const found = asked(built(program, profile), [["averaged", drawn(4)], ["turned", drawn(3)]]);
    expect(found).toEqual([
      "5 3 4 2281795753",
      "37 23 3 773767234;37 23 3 1520633256;37 23 3 1051512662;37 23 3 876922547;23 37 3 3127811264;23 37 3 4196991427;23 37 3 1409817712;23 37 3 1911494019",
    ]);
  });

  test("pictures are resized smoothly to smaller and larger sizes", () => {
    expect(asked(built(program, profile), [["resized", drawn(3)]])).toEqual(["1 1 3 2709705480;7 5 3 293240141;40 30 3 3129664015"]);
  });

  test("the orientation a camera wrote is read in either byte order", () => {
    const questions = [0, 1, 6, 8, 9].flatMap((how) => [["orientation", noted(how, true)], ["orientation", noted(how, false)]] as const);
    expect(asked(built(program, profile), questions)).toEqual(["1", "1", "1", "1", "6", "6", "8", "8", "1", "1"]);
  });

  test("damaged pictures are refused or read, and never stop the program", () => {
    const questions = pictures.flatMap(([name, , content]) => damaged(Buffer.from(content, "base64")).map((part) => [name, part] as const));
    expect(asked(built(program, profile), questions)).toHaveLength(questions.length);
  });
});
