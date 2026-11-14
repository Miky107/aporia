#!/bin/sh
# Starts the Aporia MCP server for the Claude Code and Codex plugins without requiring Node.
#
# The plugin ships this script as server/launch.sh with server/VERSION, server/SHA256SUMS and server/static/, the real
# server's answers to initialize and the list requests (scripts/launcher-stage.ts).
# 1. The executable for this platform is cached in ${CLAUDE_PLUGIN_DATA}/bin/<version>/ and its SHA-256 matches the
#    shipped sum: exec it.
# 2. Otherwise it is downloaded, gzipped, from the version's GitHub release (curl; gh for an authenticated download),
#    the archive and the executable are checked against the shipped sums, and it moves into the cache atomically.
#    The client never waits for that download to connect (first start, below):
#    - with Node 22+, the bundled JavaScript serves this session while the executable downloads for the next one;
#    - without Node, this script answers initialize and the list requests from server/static/, then hands the
#      client's stream to the executable at the first request that needs the server.
# 3. Otherwise run the bundled JavaScript with Node 22+.
# Each failure is one line on stderr; stdout belongs to the MCP protocol.
#
# Overrides: APORIA_RELEASE_BASE (download base, a directory URL holding v<version>/), APORIA_REPO (gh repository),
# APORIA_RUNTIME=executable (never Node: release checks), APORIA_SYSROOT (prefix of the dynamic loader path checked
# on Linux; tests only).
set -u

here=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd) || exit 1
version=$(cat "$here/VERSION" 2>/dev/null) || version=""
data="${CLAUDE_PLUGIN_DATA:-${XDG_CACHE_HOME:-$HOME/.cache}/aporia}"
repo="${APORIA_REPO:-miguelcsx/aporia}"
base="${APORIA_RELEASE_BASE:-https://github.com/$repo/releases/download}"
sysroot="${APORIA_SYSROOT:-}"
static="$here/static"
nl='
'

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
  [ "${APORIA_RUNTIME:-}" != executable ] && command -v node >/dev/null 2>&1 &&
    node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 22 ? 0 : 1)' >/dev/null 2>&1
}

# Sets $cache and $name for this machine's executable, and $reason when it has none (no download is tried then).
locate() {
  reason="" name="" cache=""
  [ -n "$version" ] || { reason="the plugin has no server/VERSION"; return; }
  target=$(platform)
  [ -n "$target" ] || { reason="no executable for $(uname -s) $(uname -m)"; return; }
  need=$(loader "$target")
  [ -z "$need" ] || [ -e "$sysroot$need" ] || { reason="the $target executable needs glibc ($need is missing)"; return; }
  name="aporia-v$version-$target"
  cache="$data/bin/$version/$name"
  [ -n "$(sum_of "$name")" ] || reason="the plugin has no checksum for $name"
}

# Downloads and installs the executable; the reason on stdout when it cannot.
fetch() { install "$cache" "$name" && prune; }

# ---- first start without Node: shipped answers while the executable downloads ---------------------------------
# MCP lifecycle (modelcontextprotocol.io/specification, basic/lifecycle): the client sends initialize, then the
# notifications/initialized notification, then its requests. initialize and the list requests have fixed answers
# for a build, so the build ships them; the executable then receives initialize and every notification again, in
# order, and its own answer to initialize is dropped.

# The raw value (strings keep their quotes) of the first member named $2 at object depth $1 of the JSON line $3.
json_member() {
  printf '%s\n' "$3" | awk -v at="$1" -v want="\"$2\"" '
    function close_quote(s, i) { for (i++; i <= length(s); i++) { c = substr(s, i, 1); if (c == "\\") i++; else if (c == "\"") return i } return length(s) }
    function skip(s, i) { while (substr(s, i, 1) ~ /[ \t]/) i++; return i }
    {
      d = 0
      for (i = 1; i <= length($0); i++) {
        c = substr($0, i, 1)
        if (c == "{" || c == "[") d++
        else if (c == "}" || c == "]") d--
        else if (c == "\"") {
          j = close_quote($0, i); k = skip($0, j + 1)
          if (d == at && substr($0, k, 1) == ":" && substr($0, i, j - i + 1) == want) {
            k = skip($0, k + 1)
            if (substr($0, k, 1) == "\"") { print substr($0, k, close_quote($0, k) - k + 1); exit }
            for (m = k; m <= length($0) && substr($0, m, 1) !~ /[,}\] \t]/; m++);
            print substr($0, k, m - k); exit
          }
          i = j
        }
      }
    }'
}

# The client's protocol version when the server supports it, else the newest the server supports.
negotiate() { asked=$1; shift; for v; do [ "$v" != "$asked" ] || { echo "$v"; return; }; done; echo "$1"; }

# Answers the initialize request $1 (id $2) from static/initialize.txt: line 1 lists the protocol versions, newest
# first; line 2 holds the rest of the result as JSON members without braces.
answer_initialize() {
  [ -f "$static/initialize.txt" ] || return 1
  asked=$(json_member 2 protocolVersion "$1")
  asked=${asked#\"} asked=${asked%\"}
  # shellcheck disable=SC2046 # one version per word
  pv=$(negotiate "$asked" $(sed -n 1p "$static/initialize.txt"))
  printf '{"jsonrpc":"2.0","id":%s,"result":{"protocolVersion":"%s",%s}}\n' "$2" "$pv" "$(sed -n 2p "$static/initialize.txt")"
}

# Answers request $2 of method $1 (quoted) from static/<method with / as .>.json, when the build shipped one.
answer_static() {
  m=${1#\"} m=${m%\"}
  case $m in '' | *[!A-Za-z/]*) return 1 ;; esac
  file="$static/$(printf '%s' "$m" | tr / .).json"
  [ -f "$file" ] || return 1
  printf '{"jsonrpc":"2.0","id":%s,"result":%s}\n' "$2" "$(cat "$file")"
}

# Copies the executable's output, minus its answer to request $1 (already answered here).
drop_reply() {
  [ -n "$1" ] || exec cat
  while IFS= read -r out; do
    [ "$(json_member 1 id "$out")" = "$1" ] && exec cat
    printf '%s\n' "$out"
  done
}

# Answers what it can while the download runs; at the first request that needs the server, waits for the download
# and hands the stream over. A client that leaves first ends it; the download still finishes for the next start.
serve_static() {
  note=$(mktemp "${TMPDIR:-/tmp}/aporia.XXXXXX") || return 0
  (fetch >"$note") </dev/null >/dev/null &
  job=$!
  held="" init="" pending=""
  while IFS= read -r line || [ -n "$line" ]; do
    id=$(json_member 1 id "$line") method=$(json_member 1 method "$line")
    if [ -z "$id" ]; then held="$held$line$nl"; continue; fi
    if [ "$method" = '"initialize"' ] && answer_initialize "$line" "$id"; then
      init=$id held="$held$line$nl"
      continue
    fi
    answer_static "$method" "$id" || { pending=$line; break; }
  done
  [ -n "$pending" ] || { rm -f "$note"; exit 0; }
  wait "$job"
  why=$(cat "$note")
  rm -f "$note"
  if [ -n "$why" ]; then
    why="$why, and Node 22+ is not installed; install Node 22+ or retry online"
    say "$why"
    id=$(json_member 1 id "$pending")
    printf '{"jsonrpc":"2.0","id":%s,"error":{"code":-32603,"message":"aporia: %s"}}\n' "$id" "$(printf '%s' "$why" | tr -d '\042\134')"
    exit 1
  fi
  { printf '%s%s\n' "$held" "$pending"; exec cat; } | "$cache" "$@" | drop_reply "$init"
  exit
}

# ---- start ------------------------------------------------------------------------------------------------------
locate
if [ -z "$reason" ] && verified "$cache" "$name"; then
  touch "$data/bin/$version" 2>/dev/null
  exec "$cache" "$@"
fi
if [ -z "$reason" ] && node_ok; then
  (
    why=$(fetch)
    [ -z "$why" ] || say "$why; running the bundled server with Node"
  ) </dev/null >/dev/null &
  exec node "$here/main.js" "$@"
fi
if [ -z "$reason" ]; then
  [ ! -f "$static/initialize.txt" ] || serve_static "$@"
  reason=$(fetch)
  [ -n "$reason" ] || exec "$cache" "$@"
fi
if node_ok; then
  say "$reason; running the bundled server with Node"
  exec node "$here/main.js" "$@"
fi
say "$reason, and Node 22+ is not installed; install Node 22+ or retry online"
exit 1
