# Setting up another development machine

This guide takes a fresh Windows machine, possibly signed in to a **different Claude subscription**,
to the same working setup as the original one: the same tools, Claude Code plugins, skills, rules and
MCP servers. Plan on about 30–45 minutes. Most of that is installers and sign-ins.

## What travels with the repo, and what does not

| Part of the setup | Where it lives | How the new machine gets it |
| --- | --- | --- |
| Project rules, coding standards, domain language, working context | `CLAUDE.md`, `CODING_STANDARDS.md`, `CONTEXT.md`, `docs/` | `git clone` |
| Permissions (no reading `.env` or key files; `gh pr create/checks/view` and the CI monitor allowed without a prompt) and "no AI attribution" in commits/PRs | `.claude/settings.json` | `git clone` |
| Plugins (Matt Pocock skills, grill, Docker, Azure, UI/UX, Playwright, LSPs…) and their marketplaces | `.claude/settings.json` (`enabledPlugins`, `extraKnownMarketplaces`) | bootstrap script, or the trust prompt |
| Project skill `kingsturn-ui` | `.claude/skills/` | `git clone` |
| Hooks: ruff on every edited backend file, a warning on inline-script file edits | `.claude/settings.json` (`hooks`), `.claude/hooks/` | `git clone` (they run through `uv`, so no system Python is needed) |
| Preview launch configurations for the browser pane | `.claude/launch.json` | `git clone` |
| Project MCP server `shadcn` | `.mcp.json` | `git clone` + approve once |
| Recommended user preferences (theme, update channel, auto-compact window) | `scripts/claude/user-settings.json` | bootstrap script (adds only keys you have not set) |
| **Your Claude login** | `~/.claude/.credentials.json` | sign in again — **never copy this file** |
| **Account-level connectors** (Context7, Microsoft Learn, Figma, Vercel…), Anthropic skills (docs, pdf, docx…) and any plugin turned on for the account | your claude.ai account | turn them on in the new account (step 5) |
| **Secrets** | `.env` (git-ignored) | bootstrap creates it from `.env.example`; you fill in keys |
| Claude's per-machine memory notes | `~/.claude/projects/…/memory/` | not needed: the standing rules were moved into `CLAUDE.md` |
| Session history | `~/.claude/projects/…` | does not transfer (and need not) |

## 1. Install the base tools (by hand)

With `winget install --exact --id <id>`, or from the official page:

1. **Git for Windows**: `Git.Git`, or <https://git-scm.com/download/win> (defaults are fine; it brings Git
   Bash).
2. **Docker Desktop**: `Docker.DockerDesktop`, or <https://www.docker.com/products/docker-desktop/>. Start
   it once and let it finish setting up WSL 2.
3. **Node.js LTS**: `OpenJS.NodeJS.LTS`, or <https://nodejs.org/>. Needed for the frontend checks, the
   shadcn MCP server and the language servers behind the LSP plugins.
4. **Azure CLI**: `Microsoft.AzureCLI`, or <https://aka.ms/installazurecliwindows>.
5. **Claude desktop app**: `Anthropic.Claude`, or <https://claude.ai/download>. Sign in with the account
   you will use on this machine.

## 2. Clone the repository

```powershell
git clone https://github.com/mikoyan3/KingsTurn.git
cd KingsTurn
```

Any folder works. Claude's memory is keyed to the folder path, but nothing important lives there any more.

## 3. Run the bootstrap script

```powershell
powershell -ExecutionPolicy Bypass -File scripts\bootstrap-dev.ps1
```

It is safe to re-run. In order, it:

1. creates `.env` from `.env.example` if it is missing;
2. installs `gh`, `uv` (with Python 3.13), `azd`, Bicep and the `containerapp`, `log-analytics` and
   `resource-graph` az extensions, and turns on the pre-commit hook (`git config core.hooksPath
   .githooks`, which runs `scripts/check.sh --fast`);
3. signs you in to GitHub (`gh auth login` in the browser) and Azure (`az login`, `azd auth login`);
4. installs the Claude Code CLI if `claude` is not on PATH;
5. adds every plugin marketplace from `.claude/settings.json` (recorded in the git-ignored
   `.claude/settings.local.json`) and installs every enabled plugin at project scope;
6. installs the language servers `pyright` and `typescript-language-server` with npm;
7. adds the recommended keys from `scripts/claude/user-settings.json` to `~/.claude/settings.json`,
   never overwriting a key you already set.

Then **open a new terminal** so the PATH changes apply.

> Only the Claude part again (e.g. after a new plugin was added to `.claude/settings.json`):
>
> ```powershell
> powershell -ExecutionPolicy Bypass -File scripts\bootstrap-dev.ps1 -ClaudeOnly
> ```

## 4. Open the project in Claude Code and trust it

1. In the Claude desktop app, open the **Code** tab and pick the `KingsTurn` folder.
2. Accept the **workspace trust** dialog. Project settings only take effect in a trusted folder: the
   marketplaces, the plugins and the attribution rule.
3. Approve the **`shadcn`** MCP server when asked. You can check it later with `/mcp`.
4. If the plugins do not show up yet, run `/reload-plugins` or start a new session.

Check: typing `/` should list `grill:roast`, `commit-commands:commit` and `tdd`.

## 5. Turn on the account-level pieces

These belong to the Claude **account**, not the machine, so the repo cannot carry them. Turn them on in
the new account's settings, under **Connectors** and **Skills** in claude.ai or the desktop app:

| Connector / skill | Used for |
| --- | --- |
| **Context7** | Current library docs (FastAPI, React, Vite, python-chess…). Important: our toolchain is newer than the models' training data. |
| **Microsoft Learn** | Official Azure documentation |
| Azure MCP (comes with the `azure` plugin; needs `az login`) | Reading and managing Azure resources |
| Figma, Vercel (optional) | Design work; Vercel is not used for deployment here |
| Anthropic skills: `docs`, `pdf`, `docx`, `pptx`, `xlsx`, `deep-research`, `skill-creator` | Thesis export, the defense deck, literature review |

**A plugin turned on for the claude.ai account also loads in this project**, on every machine signed in to that
account, as `<name>@synced`. In a terminal session an installed marketplace copy wins over it, so nothing
loads twice; for the desktop app the Claude Code documentation doesn't say. `claude plugin list` shows where each one
comes from. Two consequences:

- Switching a plugin off for the project takes `"<name>@synced": false` in `.claude/settings.json` as well as the
  marketplace entry.
- When `claude` says that a plugin "is enabled in project settings but isn't installed", the account's copy may
  already be doing the job. The bootstrap script with `-ClaudeOnly` installs the project's own.

## 6. Check that everything works

```powershell
docker compose up --build
```

The web app is on <http://localhost:5173> and the API on <http://localhost:8000>. In another terminal:

```powershell
docker compose run --rm api uv run pytest
```

```powershell
bash scripts/check.sh
```

`check.sh` runs what CI runs, on the host (it needs the `db` from the first command).

```powershell
uv run scripts/gh/frontier.py
```

`frontier.py` lists the GitHub issues that are ready to work on, which proves the `gh` sign-in works.
Then ask Claude in the project: *"What are the working rules in this repo?"*. It should mention issue-first
branches, TDD, no AI attribution and the Azure region policy, all from `CLAUDE.md`.

## Keeping two machines in sync

- **Code and docs:** normal git. `git pull` before you start, and push your branch before you switch machines.
- **New plugin:** add it to `.claude/settings.json` (`enabledPlugins`, plus `extraKnownMarketplaces` if
  it comes from a new marketplace) in a PR. On the other machine, `git pull` and run the bootstrap with
  `-ClaudeOnly`.
- **New standing rule** (something you tell Claude to "always" do): ask Claude to put it in `CLAUDE.md`,
  not in its memory. Memory stays on one machine; `CLAUDE.md` goes everywhere.
- **Secrets:** each machine keeps its own `.env`. Azure secrets stay in Key Vault.
