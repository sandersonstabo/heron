#include <metal_stdlib>
using namespace metal;
#pragma clang diagnostic ignored "-Wunused-function"
#pragma clang diagnostic ignored "-Wunused-variable"
#pragma clang diagnostic ignored "-Wparentheses-equality"

template <int size> struct gap { uchar bytes[size]; };

#define EACH_WIDTH(DEFINE, T) DEFINE(T) DEFINE(T##2) DEFINE(T##3) DEFINE(T##4)
#define REAL_RULES(T) \
  static inline T divided(T a, T b) { return a / b; } \
  static inline T remaining(T a, T b) { return fmod(a, b); } \
  static inline T root(T x) { return sqrt(max(x, T(0.0f))); } \
  static inline T powered(T x, T y) { T base = max(x, T(0.0f)); return select(pow(base, select(y, T(1.0f), base == T(0.0f))), T(1.0f), y == T(0.0f)); } \
  static inline T hermite(T low, T high, T x) { T width = high - low; T t = saturate(select(x - low, T(0.0f), width == T(0.0f)) / select(width, T(1.0f), width == T(0.0f))); return t * t * (T(3.0f) - T(2.0f) * t); }
#define WHOLE_RULES(T) \
  static inline T divisor(T a, T b) { return select(b, T(1), b == T(0)); }
#define SIGNED_RULES(T) \
  static inline T divisor(T a, T b) { return select(b, T(1), b == T(0) || (a == T(INT_MIN) && b == T(-1))); }
#define DIVISION_RULES(T) \
  static inline T divided(T a, T b) { return a / divisor(a, b); } \
  static inline T remaining(T a, T b) { T by = divisor(a, b); return a - a / by * by; }
EACH_WIDTH(REAL_RULES, float)
EACH_WIDTH(WHOLE_RULES, uint)
EACH_WIDTH(SIGNED_RULES, int)
EACH_WIDTH(DIVISION_RULES, uint)
EACH_WIDTH(DIVISION_RULES, int)

template <typename A, typename B> static inline auto quotient(A a, B b) { typedef decltype(a + b) T; return divided(T(a), T(b)); }
template <typename A, typename B> static inline auto modulo(A a, B b) { typedef decltype(a + b) T; return remaining(T(a), T(b)); }
template <typename T> static inline T bounded(T x, T low, T high) { return min(max(x, low), high); }
template <typename T> static inline T chosen(T no, T yes, bool test) { return test ? yes : no; }
template <typename T, int n> static inline vec<T, n> chosen(vec<T, n> no, vec<T, n> yes, vec<bool, n> test) { return select(no, yes, test); }

static inline float reach(float x) { return abs(x); }
template <int n> static inline float reach(vec<float, n> x) { return length(x); }
template <typename T> static inline float apart(T a, T b) { return reach(a - b); }

#define CONVERSIONS(N) \
  static inline int##N signed_of(float##N x) { return int##N(select(clamp(x, float##N(-2147483648.0f), float##N(2147483520.0f)), float##N(0.0f), isnan(x))); } \
  static inline int##N signed_of(int##N x) { return x; } \
  static inline int##N signed_of(uint##N x) { return int##N(x); } \
  static inline uint##N unsigned_of(float##N x) { return uint##N(select(clamp(x, float##N(0.0f), float##N(4294967040.0f)), float##N(0.0f), isnan(x))); } \
  static inline uint##N unsigned_of(int##N x) { return uint##N(x); } \
  static inline uint##N unsigned_of(uint##N x) { return x; }
CONVERSIONS()
CONVERSIONS(2)
CONVERSIONS(3)
CONVERSIONS(4)

static inline float4 texel(texture2d<float> image, int2 at, int level) {
  int2 end = int2(image.get_width(), image.get_height());
  return all(at >= int2(0)) && all(at < end) ? image.read(uint2(at), level) : float4(0.0f);
}

static inline float4 filtered(texture2d<float> image, sampler way, float2 at, float depth) { return image.sample(way, at, level(depth)); }

static inline uint within(uint at, uint size) { return min(at, size - 1u); }
template <typename T, int size, typename I> static inline uint inside(vec<T, size>, I at) { return within(uint(at), uint(size)); }
template <typename T, size_t size, typename I> static inline uint inside(array<T, size>, I at) { return within(uint(at), uint(size)); }
