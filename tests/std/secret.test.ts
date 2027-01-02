import { spawnSync } from "node:child_process";
import { describe, expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";
import { on_linux } from "../platform.ts";

const values = `use std/crypto/secret as s
use std/number/integer (hex)

W = ℤ mod 2^64

pairs = [(0, 0), (1, 0), (0, 1), (5, 5), (2^64 - 1, 0), (0, 2^64 - 1), (2^63, 2^63 - 1), (2^63 - 1, 2^63), (2^64 - 1, 2^64 - 1), (2^63, 2^63), (7, 9)]

asked : ℤ × ℤ → Text
  a, b ↦ s.is_less x y ▷ (less ↦ join (map [s.is_zero x, s.is_equal x y, less, s.carried_over x y, s.chosen less 3 4] (n ↦ decimal (residue (revealed n)))) "")
      where x = secret (a mod W), y = secret (b mod W)

truth : Bool → Text
  True   ↦ "T"
  False  ↦ "F"

table : ℤ → Secret W
  n ↦ s.looked_up (freeze (put_at (put_at (array 4 9) 1 (secret (2^63 mod W))) 3 7)) (secret (n mod W))

both : Secret W × Secret W → Text
  a, b ↦ decimal (residue (revealed a)) ⧺ decimal (residue (revealed b))

main : Text → Text
  _ ↦ join (map pairs asked ⧺ [truth (s.same_bytes [1, 2] [1, 2]), truth (s.same_bytes [1, 2] [1, 3]), truth (s.same_bytes [1] [1, 3]), truth (s.same_bytes [255, 1] [0, 1]), hex (residue (revealed (table 1))), hex (residue (revealed (table 3))), hex (residue (revealed (table 0))), s.swapped 1 5 6 ▷ both, s.swapped 0 5 6 ▷ both]) " "
`;

const computed = `use std/number/integer (hex)
use std/crypto/secret as s

W8  = ℤ mod 2^8
W32 = ℤ mod 2^32
W64 = ℤ mod 2^64
S8  = Secret W8
S32 = Secret W32
S64 = Secret W64
Pair = Pair S64 S32

wide : Array S8 × ℤ × S64 × ℤ → S64
  _, _, n, 0      ↦ n
  b, at, n, left  ↦ wide b (at + 1) (n ≪ 8 ∨ item_at b at mod W64) (left - 1)   when left > 0
  _, _, n, _      ↦ n

narrow : Array S8 × ℤ → S32
  b, at ↦ wide b at 0 4 mod W32

mixed32 : S32 × S32 × ℤ → S32
  a, _, 0  ↦ a
  a, b, n  ↦ mixed32 ((a + b * 77) ⋘ 7 ⊕ (¬ b)) (b - a ⊕ (a ≫ 3) ∨ (b ≪ n mod 31) ∧ 0xffff) (n - 1)   when n > 0
  a, _, _  ↦ a

mixed64 : S64 × S64 × ℤ → S64 × S64
  a, b, 0  ↦ (a, b)
  a, b, n  ↦ mixed64 (high_product a b + (b ⋙ 13)) (a * b ⊕ (-a) ⊕ (b ≫ n mod 63)) (n - 1)   when n > 0
  a, b, _  ↦ (a, b)

poured : (Array S64)¹ × List S64 × ℤ → (Array S64)¹
  made, [], _       ↦ made
  made, x ∷ xs, at  ↦ poured (put_at made at (x + 3)) xs (at + 1)

summed : Array S64 × ℤ × S64 → S64
  a, at, n  ↦ n   when at ≥ #a
  a, at, n  ↦ summed a (at + 1) (n + item_at a at * 5)

firsts : ∀ A. Array A × ℤ × List A → List A
  a, at, found  ↦ found   when at < 0
  a, at, found  ↦ firsts a (at - 1) (item_at a at ∷ found)

total : List S64 × S64 → S64
  [], n      ↦ n
  x ∷ xs, n  ↦ total xs (n ⊕ x * 3)

held_in : Pair → S64
  Pair a b ↦ a + b mod W64

generic : ∀ A. (Array A)¹ × A × A × ℤ → (Array A)¹
  made, x, y, n  ↦ generic (put_at (put_at made n x) (n - 1) y) y x (n - 2)   when n ≥ 1
  made, _, _, _  ↦ made

work : Array S8 → S64
  b ↦ total (firsts all 2 []) 1 + held_in (Pair x z) + summed all 0 9 + low mod W64 + total (firsts gen 7 []) 2
      where a = wide b 0 0 8, c = wide b 8 7 8, z = mixed32 (narrow b 16) (narrow b 20) 3, (x, y) = mixed64 a c 2, all = freeze (poured (array 3 0) [x, y, a] 0), gen = freeze (generic (array 8 y) x c 7),
            low = item_at (freeze (put_at (array 2 (item_at b 5)) 1 (item_at b 9 * 3 + 200))) 1

compared : Array S8 → S64
  b ↦ s.looked_up (freeze (poured (array 4 1) [2, 3, 4, 5] 0)) (s.chosen (s.is_less x y) x y ≫ 62) + s.carried_over x y
      where x = wide b 0 0 8, y = wide b 8 7 8

main : Text → Text
  t ↦ residue (revealed (work b + compared b)) = 0 ∨ s.same_secrets (part b 0 8) (secret_bytes [1, 2, 3, 4, 5, 6, 7, 0]) ▷ (True ↦ "zero"; False ↦ "other")
      where b = secret_bytes (bytes t)
`;

const tracer = `
import ctypes, os, sys
libc = ctypes.CDLL(None)
libc.ptrace.argtypes = [ctypes.c_long, ctypes.c_long, ctypes.c_void_p, ctypes.c_void_p]
libc.ptrace.restype = ctypes.c_long
def places(program, text):
    source, sink = os.pipe()
    os.write(sink, text.encode())
    os.close(sink)
    child = os.fork()
    if child == 0:
        os.dup2(source, 0)
        libc.personality(0x0040000)
        libc.ptrace(0, 0, None, None)
        os.execv(program, [program])
    os.close(source)
    os.waitpid(child, 0)
    registers, found = (ctypes.c_ulonglong * 27)(), []
    while libc.ptrace(9, child, None, None) >= 0:
        _, status = os.waitpid(child, 0)
        if not os.WIFSTOPPED(status):
            break
        libc.ptrace(12, child, None, ctypes.cast(registers, ctypes.c_void_p))
        found.append(registers[16])
    return found
traces = [places(sys.argv[1], text) for text in sys.argv[2:]]
sys.stdout.flush()
print("same" if len(traces[0]) > 1000 and all(trace == traces[0] for trace in traces) else "different")
`;

describe.each(["debug", "release"])("secret numbers in %s", (profile) => {
  test("give the right results without a choice", () => {
    const root = write_files({ "values.heron": values });
    const stdout = "11004 00004 10103 01004 00004 10103 00004 00103 01014 01014 00103 T F F F 8000000000000000 7 9 65 56";
    expect(run(compiler(), "", "run", `--profile=${profile}`, `${root}/values.heron`)).toMatchObject({ status: 0, stdout });
  });

  test.runIf(on_linux)("take the same instructions whatever they are", () => {
    const root = write_files({ "secret.heron": computed });
    expect(run(compiler(), "", "build", `--profile=${profile}`, `${root}/secret.heron`, `${root}/secret`)).toMatchObject({ status: 0 });
    const texts = ["~".repeat(24), "\u0001".repeat(24)];
    const { stdout } = spawnSync("python3", ["-I", "-c", tracer, `${root}/secret`, ...texts], { encoding: "utf8" });
    expect(stdout.replaceAll(/other|zero/gu, "").trim()).toBe("same");
  });
});
