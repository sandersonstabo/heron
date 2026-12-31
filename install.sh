#!/bin/sh
set -eu

fail() {
    printf 'heron: %s\n' "$*" >&2
    exit 1
}

system=$(uname -s)
cpu=$(uname -m)
case "$system $cpu" in
    'Linux x86_64') asset=heron-linux-x86_64 ;;
    'Darwin arm64') asset=heron-mac-arm64 ;;
    Linux*) fail "unsupported CPU $cpu. Heron on Linux requires x86-64." ;;
    Darwin*) fail "unsupported CPU $cpu. Heron on macOS requires an Apple chip." ;;
    *) fail "unsupported system $system. Heron requires Linux or macOS here, and install.ps1 installs it on Windows." ;;
esac
[ "$#" -le 1 ] || fail 'usage: sh install.sh [version]'
base=${HERON_RELEASES:-https://github.com/sandersonstabo/heron/releases}
if [ "$#" = 1 ]; then
    version=${1#v}
    case "$version" in
        ''|*[!0-9.]*) fail 'expected a version such as 1.2.3' ;;
    esac
    printf '%s\n' "$version" | grep -Eq '^(0|[1-9][0-9]{0,17})(\.(0|[1-9][0-9]{0,17})){2}$' ||
        fail 'expected a version such as 1.2.3'
    url=$base/download/v$version
else
    url=$base/latest/download
fi

directory=${HERON_INSTALL:-"$HOME/.local/bin"}
case "$directory" in
    /*) ;;
    *) directory=$PWD/$directory ;;
esac
case "$base" in
    https://*) ;;
    *) fail 'use an HTTPS release mirror or unset HERON_RELEASES' ;;
esac
if command -v curl >/dev/null 2>&1; then
    client=curl
elif command -v wget >/dev/null 2>&1; then
    client=wget
    if wget --version 2>/dev/null | grep -q "GNU Wget"; then
        client=gnu_wget
    fi
else
    fail 'install curl or wget with trusted CA certificates and retry'
fi
if command -v sha256sum >/dev/null 2>&1; then
    hashed() { sha256sum "$1"; }
elif command -v shasum >/dev/null 2>&1; then
    hashed() { shasum -a 256 "$1"; }
else
    fail 'install sha256sum and retry'
fi
storage_error() {
    fail "check free space and write access in $directory or set HERON_INSTALL to a writable directory, then retry"
}
mkdir -p "$directory" || storage_error
[ ! -d "$directory/heron" ] || fail "$directory/heron is a directory. Choose another HERON_INSTALL directory."
work=$(mktemp -d "$directory/.heron-XXXXXXXX") || storage_error
trap 'rm -rf "$work"' 0
trap 'exit 1' HUP INT TERM
download() {
    case "$client" in
        curl) curl -q -fsSL --proto '=https' --proto-redir '=https' --max-redirs 5 "$url/$1" -o "$work/$1" ;;
        gnu_wget) wget -q -t 1 -O "$work/$1" "$url/$1" ;;
        wget) wget -q -O "$work/$1" "$url/$1" ;;
    esac || fail "could not download $1 from $url. Check the version, network, certificates and free space, then retry."
}
download "$asset.sha256"
download "$asset"
[ -s "$work/$asset" ] || fail 'empty download. Check the connection and retry.'
(
    cd "$work" || storage_error
    actual=$(hashed "$asset") || storage_error
    expected=$(cat "$asset.sha256") || storage_error
    [ "$actual" = "$expected" ] || fail 'SHA-256 check failed. Retry from a trusted release source.'
    chmod 755 "$asset" || storage_error
    mv -f "$asset" "$directory/heron" || storage_error
)
printf 'Installed %s/heron\n' "$directory"
case ":${PATH:-}:" in
    *:"$directory":*) ;;
    *) printf "Add this to your shell profile and restart your shell:\n  export PATH='%s':\"\$PATH\"\n" "$(printf %s "$directory" | sed "s/'/'\\\\''/g")" ;;
esac
