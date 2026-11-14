# Aporia plugin marketplace

Generated from https://github.com/miguelcsx/aporia by CI. Do not edit by hand.

- Codex, public repo: `codex plugin marketplace add miguelcsx/aporia --ref marketplace`.
- Codex, private repo: `codex plugin marketplace add git@github.com:miguelcsx/aporia.git --ref marketplace`.
- Then install with `codex plugin add aporia@aporia`.
- Claude (Desktop, claude.ai, Code): add the repository `miguelcsx/aporia` as a plugin marketplace and install `aporia`.
- Claude Code project settings: declare `{"source": "github", "repo": "miguelcsx/aporia", "ref": "marketplace"}` in
  `extraKnownMarketplaces` (or a `marketplace-v<version>` tag to pin a release) and enable `aporia@aporia`.
- The plugin's launcher downloads the server executable from the GitHub release named by `plugins/aporia/server/VERSION`.
