#!/bin/sh
# Starts the Aporia MCP server for the Claude Code and Codex plugins without requiring Node.
#
# The plugin ships this script as server/launch.sh with server/VERSION and server/SHA256SUMS (scripts/launcher-stage.ts).
# 1. The executable for this platform is cached in ${CLAUDE_PLUGIN_DATA}/bin/<version>/ and its SHA-256 matches the
#    shipped sum: exec it.
# 2. Otherwise download the gzipped executable from the version's GitHub release (curl; gh for an authenticated download),
#    check the archive and the executable against the shipped sums, move it into the cache atomically and exec it.
# 3. Otherwise run the bundled JavaScript with Node 22+.
# Each failure is one line on stderr; stdout belongs to the MCP protocol.
#
# Overrides: APORIA_RELEASE_BASE (download base, a directory URL holding v<version>/), APORIA_REPO (gh repository),
# APORIA_SYSROOT (prefix of the dynamic loader path checked on Linux; tests only).
set -u

here=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd) || exit 1
version=$(cat "$here/VERSION" 2>/dev/null) || version=""
data="${CLAUDE_PLUGIN_DATA:-${XDG_CACHE_HOME:-$HOME/.cache}/aporia}"
repo="${APORIA_REPO:-miguelcsx/aporia}"
base="${APORIA_RELEASE_BASE:-https://github.com/$repo/releases/download}"
sysroot="${APORIA_SYSROOT:-}"

say() { printf 'aporia: %s\n' "$*" >&2; }

# uname values -> release platform names; empty when this platform has no executable.
platform() {
  case "$(uname -s)" in Darwin) os=darwin ;; Linux) os=linux ;; *) return 0 ;; esac
  case "$(uname -m)" in arm64 | aarch64) arch=arm64 ;; x86_64 | amd64) arch=x64 ;; *) return 0 ;; esac
  printf '%s-%s' "$os" "$arch"
}

# The dynamic loader (ELF interpreter) a Linux executable needs; empty where none is needed. The executables link
# glibc, so on musl (Alpine) or NixOS the loader is absent and exec would fail with "not found" instead of using Node.
loader() {
  case "$1" in linux-x64) echo /lib64/ld-linux-x86-64.so.2 ;; linux-arm64) echo /lib/ld-linux-aarch64.so.1 ;; esac
}

# The shipped sum of a file name, or nothing.
sum_of() { awk -v name="$1" '$2 == name { print $1; exit }' "$here/SHA256SUMS" 2>/dev/null; }

# Every start hashes the 130 MB executable: coreutils sha256sum takes 0.07 s where Perl's shasum takes 0.32 s (Apple
# silicon), so shasum is only the fallback for systems without sha256sum (macOS before 15).
hash_of() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | awk '{ print $1 }'
  else
    shasum -a 256 "$1" | awk '{ print $1 }'
  fi
}

# True when file $1 exists and hashes to the shipped sum of name $2.
verified() {
  expected=$(sum_of "$2")
  [ -n "$expected" ] && [ -f "$1" ] && [ "$(hash_of "$1")" = "$expected" ]
}

# Downloaders, tried in the order of $downloaders: each writes the release asset $1 to the file $2.
# curl gives up on an unreachable host within about 11 s (two 5 s connects and one 1 s pause), so a network that drops
# packets still leaves time for gh and Node inside the host's 30 s MCP start timeout.
downloaders="by_curl by_gh"
# shellcheck disable=SC2329 # called through $downloaders
by_curl() { command -v curl >/dev/null 2>&1 && curl -fsL --connect-timeout 5 --retry 1 -o "$2" "$base/v$version/$1" 2>/dev/null; }
# shellcheck disable=SC2329 # called through $downloaders
by_gh() { command -v gh >/dev/null 2>&1 && gh release download "v$version" -R "$repo" -p "$1" -O "$2" --clobber >/dev/null 2>&1; }

# Downloads, checks and installs the executable $2 into the cache file $1; the reason on stdout when it cannot.
install() {
  dir=$(dirname -- "$1")
  mkdir -p "$dir" || { echo "cannot create $dir"; return 1; }
  part="$dir/.$2.$$"
  # Runs in the $(native) subshell, so a host that stops the server mid-download leaves no partial file behind.
  trap 'rm -f "$part.gz" "$part"' EXIT
  trap 'exit 1' HUP INT TERM
  for fetch in $downloaders; do
    rm -f "$part.gz" "$part"
    "$fetch" "$2.gz" "$part.gz" || continue
    if ! verified "$part.gz" "$2.gz"; then
      rm -f "$part.gz"
      echo "the downloaded $2.gz does not match its checksum"
      return 1
    fi
    gunzip -c "$part.gz" >"$part" 2>/dev/null
    rm -f "$part.gz"
    if verified "$part" "$2" && chmod +x "$part" && mv -f "$part" "$1"; then return 0; fi
    rm -f "$part"
    echo "the unpacked $2 does not match its checksum"
    return 1
  done
  rm -f "$part.gz" "$part"
  echo "cannot download $2 (offline, or the release v$version is missing)"
  return 1
}

# Each version's executable is 130 MB and the data directory outlives updates, so a new install removes cached
# versions no session started for 30 days; projects pinned to another version keep theirs while they are used.
prune() { find "$data/bin" -mindepth 1 -maxdepth 1 -type d ! -name "$version" -mtime +30 -exec rm -rf {} + >/dev/null 2>&1; }

node_ok() {
  command -v node >/dev/null 2>&1 &&
    node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 22 ? 0 : 1)' >/dev/null 2>&1
}

# The reason the executable cannot run, empty when it is ready at $cache.
native() {
  [ -n "$version" ] || { echo "the plugin has no server/VERSION"; return 0; }
  target=$(platform)
  [ -n "$target" ] || { echo "no executable for $(uname -s) $(uname -m)"; return 0; }
  need=$(loader "$target")
  [ -z "$need" ] || [ -e "$sysroot$need" ] || { echo "the $target executable needs glibc ($need is missing)"; return 0; }
  name="aporia-v$version-$target"
  cache="$data/bin/$version/$name"
  [ -n "$(sum_of "$name")" ] || { echo "the plugin has no checksum for $name"; return 0; }
  if verified "$cache" "$name"; then
    touch "$data/bin/$version" 2>/dev/null
    return 0
  fi
  install "$cache" "$name" && prune
  return 0
}

reason=$(native)
[ -z "$reason" ] && exec "$data/bin/$version/aporia-v$version-$(platform)" "$@"
if node_ok; then
  say "$reason; running the bundled server with Node"
  exec node "$here/main.js" "$@"
fi
say "$reason, and Node 22+ is not installed; install Node 22+ or retry online"
exit 1
