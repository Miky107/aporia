#!/usr/bin/env bash
# A small code repository with one failing test, shared by the code-repo cases.
set -euo pipefail
mkdir -p src test
cat > package.json <<'JSON'
{ "name": "users", "type": "module", "scripts": { "test": "node --test" } }
JSON
cat > src/users.js <<'JS'
export function getUser(users, id) {
  for (let i = 0; i <= users.length; i++) if (users[i].id === id) return users[i];
  return undefined;
}
JS
cat > test/users.test.js <<'JS'
import { test } from "node:test";
import assert from "node:assert/strict";
import { getUser } from "../src/users.js";
test("a missing id gives undefined", () => assert.equal(getUser([{ id: 1 }], 2), undefined));
JS
git init -q
