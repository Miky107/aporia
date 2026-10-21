import { realpath, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { ToolKind } from "../ports";
import { cleanup, tempDir } from "../testing/helpers";
import { defaultPermissionPolicy } from "./permissions";

afterEach(cleanup);

describe("defaultPermissionPolicy", () => {
  it("allows reasoning, which touches nothing", async () => {
    await expect(defaultPermissionPolicy({ kind: "think", locations: [] }, [])).resolves.toBe(
      "allow",
    );
  });

  it("allows reads and searches when every location is inside a grant", async () => {
    const root = await realpath(await tempDir());
    const file = join(root, "a.txt");
    await writeFile(file, "x");
    await expect(
      defaultPermissionPolicy({ kind: "read", locations: [file] }, [root]),
    ).resolves.toBe("allow");
    await expect(
      defaultPermissionPolicy({ kind: "search", locations: [root] }, [root]),
    ).resolves.toBe("allow");
  });
});

describe("defaultPermissionPolicy — denials", () => {
  it("denies a read outside the grant", async () => {
    const root = await realpath(await tempDir());
    const outside = await realpath(await tempDir());
    const file = join(outside, "secret.txt");
    await writeFile(file, "x");
    await expect(
      defaultPermissionPolicy({ kind: "read", locations: [file] }, [root]),
    ).resolves.toBe("deny");
  });

  it("denies a read that reaches outside the grant through a symlink", async () => {
    const root = await realpath(await tempDir());
    const outside = await realpath(await tempDir());
    const secret = join(outside, "secret.txt");
    await writeFile(secret, "x");
    const link = join(root, "link.txt");
    await symlink(secret, link);
    await expect(
      defaultPermissionPolicy({ kind: "read", locations: [link] }, [root]),
    ).resolves.toBe("deny");
  });

  it("denies when one of several locations falls outside the grant", async () => {
    const root = await realpath(await tempDir());
    const outside = await realpath(await tempDir());
    const inside = join(root, "a.txt");
    const foreign = join(outside, "b.txt");
    await writeFile(inside, "x");
    await writeFile(foreign, "x");
    const request = { kind: "read", locations: [inside, foreign] } as const;
    await expect(defaultPermissionPolicy(request, [root])).resolves.toBe("deny");
  });

  it("denies a read that names no location", async () => {
    await expect(defaultPermissionPolicy({ kind: "read", locations: [] }, ["/tmp"])).resolves.toBe(
      "deny",
    );
  });

  it.each<ToolKind>(["edit", "delete", "move", "execute", "fetch", "switch_mode", "other"])(
    "denies %s requests regardless of location",
    async (kind) => {
      const root = await realpath(await tempDir());
      await expect(defaultPermissionPolicy({ kind, locations: [root] }, [root])).resolves.toBe(
        "deny",
      );
    },
  );
});
