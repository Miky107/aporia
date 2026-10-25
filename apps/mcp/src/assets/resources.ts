import { ResourceTemplate, type McpServer } from "@modelcontextprotocol/server";
import { loadAsset } from "./store.js";
/** Images travel through MCP, so no persistent public image server or new network policy is needed. */
export function registerProjectAssets(server: McpServer, home: string): void {
  server.registerResource(
    "Project visual asset",
    new ResourceTemplate("aporia://projects/{project}/assets/{hash}", { list: undefined }),
    {},
    async (uri, variables) => {
      const project = String(variables["project"]),
        hash = String(variables["hash"]),
        asset = await loadAsset(home, project, hash);
      if (!asset) throw new Error("unknown project visual asset");
      return { contents: [{ uri: uri.href, mimeType: asset.mimeType, blob: asset.data }] };
    },
  );
}
