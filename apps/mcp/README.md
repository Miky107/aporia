# Aporia MCP

Aporia como servidor MCP: el método vive en `playbooks/`, las figuras en `@aporia/scene-runtime` y la memoria en un archivo JSON. Funciona en cualquier cliente con MCP Apps (Claude, ChatGPT, VS Code, Goose…).

| Tool                        | Qué hace                                                                                                                                                                                                       |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `get_playbook(profile)`     | Método base + playbook del perfil (`estudiante`, `investigador`, `creador`). Un perfil nuevo es un `.md` más en `playbooks/`.                                                                                  |
| `get_learner()`             | Perfil, objetivo, conceptos con estado, errores abiertos y última evidencia.                                                                                                                                   |
| `update_learner(...)`       | Registra evidencia sobre un concepto (`exploring` / `shaky` / `solid`).                                                                                                                                        |
| `show_scene(scene \| spec)` | Muestra una escena interactiva. Pide una predicción, desbloquea los controles y envía al chat lo que la persona predice, mueve y observa. Valida el spec y devuelve los errores para que el modelo lo corrija. |

La memoria se guarda en `~/.aporia/learner.json` (se puede cambiar con `APORIA_LEARNER_FILE`).

## Probar sin ningún chat

```bash
pnpm --dir apps/mcp build:widget
```

```bash
pnpm --dir apps/mcp dev-host
```

Abre http://127.0.0.1:5180: la escena a la izquierda y, a la derecha, lo que enviaría al chat.

## Claude Desktop (local, stdio)

En `~/Library/Application Support/Claude/claude_desktop_config.json` (ejecuta `pnpm --dir apps/mcp build:widget` antes):

```json
{
  "mcpServers": {
    "aporia": {
      "command": "/Users/mcs/Documents/code/personal/aporia/apps/mcp/node_modules/.bin/tsx",
      "args": ["/Users/mcs/Documents/code/personal/aporia/apps/mcp/src/main.ts", "--stdio"]
    }
  }
}
```

## ChatGPT y claude.ai (remoto, HTTP)

Los dos necesitan una URL HTTPS pública. Levanta el servidor y un túnel:

```bash
pnpm --dir apps/mcp dev
```

```bash
cloudflared tunnel --url http://127.0.0.1:3333
```

- **ChatGPT:** Settings → Apps & Connectors → Advanced → activar _Developer mode_ → Create, con URL `https://<túnel>/mcp` y sin autenticación.
- **claude.ai:** Settings → Connectors → Add custom connector, con URL `https://<túnel>/mcp`.

El servidor no tiene autenticación: cualquiera que conozca la URL del túnel puede usarlo. Sirve para probar; antes de dejarlo publicado hay que añadir un token.

## Instalar desde GitHub (Claude y Codex, sin zip ni npm)

CI construye el plugin y lo publica en el branch `marketplace` cada vez que cambia `apps/mcp`, `packages` o `contracts`
en `main` (y en cada tag `v*`). El número de build pasa a ser la versión de parche (0.1.<build>), así que Claude y Codex
ven una versión nueva y actualizan. Una sola carpeta `plugins/aporia` sirve a los dos: Codex lee `plugin.json` y
`mcp.json`; Claude lee `.claude-plugin/plugin.json` y `.mcp.json`.

**Claude Desktop o claude.ai:** Customize → Plugins → Add → Add marketplace → `miguelcsx/aporia` → instala **Aporia**.
El `.claude-plugin/marketplace.json` de `main` apunta al plugin construido en el branch `marketplace`.

**Claude Code:**

```bash
claude plugin marketplace add miguelcsx/aporia
```

```bash
claude plugin install aporia@aporia
```

**Codex (ChatGPT Desktop):**

Si el repositorio sigue siendo privado, usa SSH:

```bash
codex plugin marketplace add git@github.com:miguelcsx/aporia.git --ref marketplace
```

Si el repositorio ya es público, también funciona la forma corta:

```bash
codex plugin marketplace add miguelcsx/aporia --ref marketplace
```

```bash
codex plugin add aporia@aporia
```

Para actualizar Codex a mano: `codex plugin marketplace upgrade aporia`. Claude refresca sus marketplaces solo.

Mientras el repositorio sea privado, la forma corta hace que Codex clone por HTTPS sin credenciales y falla. La
dirección SSH anterior está comprobada. Claude sí instala
con `miguelcsx/aporia` en una máquina con acceso a GitHub (comprobado con Claude Code). En general cada máquina necesita
acceso de lectura a GitHub (SSH o `gh auth login`), y
claude.ai puede no ver el repositorio si tu cuenta de GitHub no está conectada (sin comprobar). Con el repositorio
público no hace falta nada.

Para probar el branch localmente: `pnpm --dir apps/mcp release` deja el marketplace en `dist/github-marketplace`.

## Primer mensaje sugerido

> Quiero entender por qué el área de un cuadrado crece como crece. Usa Aporia.

El modelo debería llamar a `get_playbook`, hacer una pregunta de diagnóstico y luego `show_scene` con `duplicar-cuadrado`.

## Añadir escenas

Una escena ya hecha es un spec en `src/scenes/` registrado en `src/scenes/index.ts`. `pnpm --dir apps/mcp check:scene` la valida y genera el SVG. El modelo también puede componer specs nuevos: la descripción de `show_scene` resume las reglas de `contracts/prompts/compose.scene.yaml`.
