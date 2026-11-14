# Aporia

Aporia helps you work toward a goal through explanations, useful attempts and interactive figures.
It adapts to your questions, keeps the reasoning in project memory and uses predictions when they help.
Figures expose relationships through drawings, 3D objects or simulations; the conversation carries the explanation.

## Install

In Claude Code: `/plugin install aporia --marketplace miguelcsx/aporia`. In Claude Desktop or claude.ai: Customize >
Plugins > Add marketplace, enter `miguelcsx/aporia`, then install Aporia.

## Use it

Tell Claude what you want to understand or solve. It starts a project with aporia_begin, asks, shows figures with
aporia_show and tells you your progress in words.

## Requirements

None on macOS and Linux: on first start the plugin downloads Aporia's executable for your computer from the GitHub
release, checks its SHA-256 and keeps it with the plugin's data. Claude connects at once meanwhile: with Node 22 or
newer the bundled server serves that first session, and without Node the plugin answers from files it ships until the
executable is ready. Offline, or on another system, it runs the bundled server with Node 22 or newer.

## Data

Projects are files on your computer under ~/.aporia/projects. The plugin sends nothing anywhere else; what you write
reaches Claude like any conversation.
