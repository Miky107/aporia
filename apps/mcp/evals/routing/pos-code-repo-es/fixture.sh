#!/usr/bin/env bash
# The shared code repository: one source file, one failing test, no commit.
set -euo pipefail
exec bash "$(dirname "$0")/../fixture-repo.sh"
