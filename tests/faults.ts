export const known_faults: Readonly<Record<string, ReadonlyArray<string>>> = {
  "src/std/number/fourier.heron": ["real_back", "transform_modulo"],
  "src/std/number/integer.heron": ["digits_value"],
  "src/std/number/matrix.heron": ["cholesky", "column", "determinant", "item", "row", "singular", "solve", "symmetric", "to_rows", "trace"],
  "src/std/number/precise.heron": ["arctangent", "sine_and_cosine"],
  "src/std/text/tables/stages.heron": ["place_of", "short_at", "wide_at"],
};
