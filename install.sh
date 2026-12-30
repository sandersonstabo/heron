#!/bin/sh
set -eu

fail() {
    printf 'heron: %s\n' "$*" >&2
    exit 1
}

system=$(uname -s)
cpu=$(uname -m)
[ "$system" = Linux ] || fail "unsupported system $system. Heron requires Linux."
[ "$cpu" = x86_64 ] || fail "unsupported CPU $cpu. Heron requires x86-64."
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
mkdir -p "$directory"
[ ! -d "$directory/heron" ] || fail "$directory/heron is a directory"
work=$(mktemp -d "$directory/.heron-XXXXXXXX")
trap 'rm -rf "$work"' EXIT
trap 'exit 1' HUP INT TERM
asset=heron-linux-x86_64
download() {
    curl -q -fsSL --proto '=https' --proto-redir '=https' --max-redirs 5 "$url/$1" -o "$work/$1" ||
        fail "could not download $1 from $url"
}
download "$asset.sha256"
download "$asset"
[ -s "$work/$asset" ] || fail 'empty download'
(
    cd "$work"
    sha256sum "$asset" > actual
    cmp -s actual "$asset.sha256" || fail 'SHA-256 check failed'
    chmod 755 "$asset"
    mv -f "$asset" "$directory/heron"
)
printf 'Installed %s/heron\n' "$directory"
case ":${PATH:-}:" in
    *:"$directory":*) ;;
    *) printf "Add this to your shell profile and restart your shell:\n  export PATH='%s':\"\$PATH\"\n" "$(printf %s "$directory" | sed "s/'/'\\\\''/g")" ;;
esac
