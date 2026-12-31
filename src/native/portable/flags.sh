portable_flags() {
  local processor=$1 include=$2
  echo --target="$processor-linux-musl" -nostdinc -isystem "$include" -isystem "$(clang -print-resource-dir)/include" \
    -D__heron__=1 -femulated-tls -fno-pic -fno-pie -fno-stack-protector -fno-unwind-tables -fno-asynchronous-unwind-tables -fno-addrsig
  case "$processor" in
    x86_64) echo -mno-red-zone ;;
    aarch64) echo -mcpu=apple-m1 -ffixed-x18 -mno-outline-atomics -Xclang -mlong-double-64 ;;
    *) echo "a portable library is for x86_64 or aarch64, and \`$processor\` is neither" >&2; return 1 ;;
  esac
}
