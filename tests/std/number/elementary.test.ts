import { describe, expect, test } from "vitest";
import { answers_of } from "../../heron.ts";

const program = String.raw`use std/number/elementary as el
use std/text/text (split)
use std/number/integer (whole)
use std/number/float (read_float, show_float)
use std/number/special
use std/number/precise (Near)
use std/number/precise as near

main : Text → Text
  t ↦ join (map (split t "\n") answered) "\n"

number : Text → F64
  t ↦ read_float t ▷ (x ↦ x; ✗ _ ↦ 0.0)

answered : Text → Text
  line ↦ split line " " ▷ (
      ["pi", digits] ↦ whole digits ▷ (n ↦ near.pi_to (n * 4) ▷ (Near top down _ ↦ decimal (top * 10^(n ≥ 0 ▷ (True ↦ n; False ↦ 0)) ≫ (down ≥ 0 ▷ (True ↦ down; False ↦ 0)))); ✗ _ ↦ "?");
      [name, a] ↦ show_float (asked name (number a));
      [name, a, b] ↦ show_float (both name (number a) (number b));
      _ ↦ "?")

both : Text × F64 × F64 → F64
  "pow", x, y     ↦ el.pow x y
  "atan2", x, y   ↦ el.arctan2 x y
  "hypot", x, y   ↦ el.hypotenuse x y
  "beta", x, y    ↦ beta x y
  "gammap", x, y  ↦ gamma_below x y
  _, _, _         ↦ 0.0

asked : Text × F64 → F64
  "exp", x     ↦ el.exp x
  "exp2", x    ↦ el.exp2 x
  "exp10", x   ↦ el.exp10 x
  "expm1", x   ↦ el.exp_less_one x
  "log", x     ↦ el.log x
  "log2", x    ↦ el.log2 x
  "log10", x   ↦ el.log10 x
  "log1p", x   ↦ el.log_one_plus x
  "sin", x     ↦ el.sin x
  "cos", x     ↦ el.cos x
  "tan", x     ↦ el.tan x
  "asin", x    ↦ el.arcsin x
  "acos", x    ↦ el.arccos x
  "atan", x    ↦ el.arctan x
  "sinh", x    ↦ el.sinh x
  "cosh", x    ↦ el.cosh x
  "tanh", x    ↦ el.tanh x
  "asinh", x   ↦ el.arcsinh x
  "acosh", x   ↦ el.arccosh x
  "atanh", x   ↦ el.arctanh x
  "cbrt", x    ↦ el.cube_root x
  "erf", x     ↦ erf x
  "erfc", x    ↦ erfc x
  "gamma", x   ↦ gamma x
  "lgamma", x  ↦ log_gamma x
  "place", x   ↦ normal_place x
  _, _         ↦ 0.0
`;

const known: Readonly<Record<string, ReadonlyArray<readonly [string, string]>>> = {
  "round correctly, in the hardest known cases too": [
    ["exp 1.0", "2.718281828459045"],
    ["exp -0.5", "0.6065306597126334"],
    ["exp 1.5e-13", "1.00000000000015"],
    ["exp 6.5e-14", "1.000000000000065"],
    ["exp 0.47194196109272", "1.6031043386024133"],
    ["exp10 23.0", "1e23"],
    ["exp10 -5.0", "1e-5"],
    ["log 2.0", "0.6931471805599453"],
    ["log 2.1378975989774995", "0.7598229157483802"],
    ["log2 8.0", "3.0"],
    ["log10 1000.0", "3.0"],
    ["log10 2.0", "0.3010299956639812"],
    ["sin 1e22", "-0.8522008497671888"],
    ["cos 1e22", "0.523214785395139"],
    ["sin 0.5", "0.479425538604203"],
    ["cos 1.0471975511965976", "0.5000000000000001"],
    ["tan 1.5707963267948966", "1.633123935319537e16"],
    ["sin 3.141592653589793", "1.2246467991473532e-16"],
    ["cos 5.319372648326541e255", "-4.687165924254628e-19"],
    ["asin 0.5", "0.5235987755982989"],
    ["acos 0.5", "1.0471975511965979"],
    ["atan 1.0", "0.7853981633974483"],
    ["sinh 1.0", "1.1752011936438014"],
    ["cosh 1.0", "1.5430806348152437"],
    ["tanh 0.1", "0.09966799462495582"],
    ["asinh 1.0", "0.881373587019543"],
    ["acosh 2.0", "1.3169578969248168"],
    ["atanh 0.5", "0.5493061443340549"],
    ["cbrt 27.0", "3.0"],
    ["cbrt -0.001", "-0.1"],
  ],
  "keep small answers exact": [
    ["expm1 1e-10", "1.00000000005e-10"],
    ["log1p 1e-10", "9.999999999500001e-11"],
    ["expm1 1e-300", "1e-300"],
    ["sin 1e-300", "1e-300"],
    ["sinh 1e-8", "1e-8"],
    ["atanh -1e-12", "-1e-12"],
    ["erf 1e-20", "1.1283791670955125e-20"],
  ],
  "reach the ends of the range": [
    ["exp 709.78", "1.7928227943945155e308"],
    ["exp 709.79", "infinity"],
    ["exp -745.1", "5e-324"],
    ["exp -745.2", "0.0"],
    ["exp2 -1074.0", "5e-324"],
    ["exp2 1023.5", "1.2711610061536464e308"],
    ["exp10 308.25", "1.7782794100389228e308"],
    ["log 5e-324", "-744.4400719213812"],
    ["log 1.7976931348623157e308", "709.782712893384"],
    ["cosh 710.4", "1.6663642832806496e308"],
    ["erfc 26.5", "2.2109076642637343e-307"],
    ["gamma 171.6", "1.5858969096672565e308"],
    ["gamma 172.0", "infinity"],
  ],
  "raise to a power, also exact ones and halves": [
    ["pow 2.0 0.5", "1.4142135623730951"],
    ["pow 3.0 34.0", "1.6677181699666568e16"],
    ["pow 134217729.0 2.0", "1.801439877791744e16"],
    ["pow 0.0001 0.25", "0.1"],
    ["pow -2.0 3.0", "-8.0"],
    ["pow -8.0 0.3333333333333333", "nan"],
    ["pow 0.0 -1.0", "infinity"],
    ["pow -0.0 -3.0", "-infinity"],
    ["pow nan 0.0", "1.0"],
    ["pow 1.0 nan", "1.0"],
    ["pow 1.0000000000000002 1e16", "9.21143870499353"],
    ["pow 10.0 -320.5", "3.16e-321"],
    ["pow 0.9999999999999999 -infinity", "infinity"],
  ],
  "give the angle of a point in every quarter, and the longest side": [
    ["atan2 1.0 1.0", "0.7853981633974483"],
    ["atan2 1.0 -1.0", "2.356194490192345"],
    ["atan2 -1.0 -1.0", "-2.356194490192345"],
    ["atan2 0.0 -1.0", "3.141592653589793"],
    ["atan2 -0.0 -1.0", "-3.141592653589793"],
    ["atan2 -0.0 1.0", "-0.0"],
    ["atan2 1e-300 -1e300", "3.141592653589793"],
    ["atan2 infinity -infinity", "2.356194490192345"],
    ["hypot 3.0 4.0", "5.0"],
    ["hypot 1e308 1e308", "1.4142135623730951e308"],
    ["hypot 5e-324 5e-324", "5e-324"],
    ["hypot nan infinity", "infinity"],
  ],
  "have edges where the mathematics has them": [
    ["log 0.0", "-infinity"],
    ["log -1.0", "nan"],
    ["log1p -1.0", "-infinity"],
    ["asin 1.5", "nan"],
    ["acosh 0.5", "nan"],
    ["atanh 1.0", "infinity"],
    ["sin infinity", "nan"],
    ["gamma -0.0", "-infinity"],
    ["gamma -3.0", "nan"],
    ["lgamma 0.0", "infinity"],
    ["tanh -infinity", "-1.0"],
  ],
  "know gamma, its share, beta and the normal place": [
    ["gamma 0.5", "1.772453850905516"],
    ["gamma 5.0", "24.0"],
    ["gamma -1.5", "2.363271801207355"],
    ["lgamma 100.5", "361.4355404677776"],
    ["lgamma 1.0000000001", "-5.772157125783244e-11"],
    ["beta 2.5 3.5", "0.03681553890925539"],
    ["gammap 3.0 2.5", "0.45618688411667035"],
    ["place 0.975", "1.9599639845400538"],
    ["place 1e-300", "-37.0470962993612"],
    ["erf 0.5", "0.5204998778130465"],
  ],
  "work out pi to as many digits as asked": [
    ["pi 60", "3141592653589793238462643383279502884197169399375105820974944"],
  ],
};

describe.each(["debug", "release"])("float functions in a %s build", (profile) => {
  const answers = answers_of(program, profile);

  test.each(Object.entries(known))("%s", (_, cases) => {
    expect(answers(cases.map(([question]) => question))).toEqual(cases.map(([, answer]) => answer));
  });
});
