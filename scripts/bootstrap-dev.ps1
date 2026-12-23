<#
.SYNOPSIS
    One-time developer machine setup for KingsTurn (Windows). Safe to re-run.

.DESCRIPTION
    Installs the CLIs the project uses (from their official sources), then walks you through the
    interactive sign-ins that only you can do. Tools already present are skipped.

      gh    GitHub CLI          issues, PRs, task graph scripts
      uv    Python toolchain    Python 3.13, dependencies, scripts
      azd   Azure Developer CLI provisioning + deployment
      bicep (via az)            infrastructure as code
      claude                    Claude Code CLI, the project's plugins, language servers, user settings

    It also creates .env from .env.example when .env is missing.
    Not installed here (install them by hand first): Git, Docker Desktop, Node.js LTS, Azure CLI.
    Full walkthrough: docs/guides/new-machine-setup.md

.PARAMETER ClaudeOnly
    Run only the Claude Code part (plugins, language servers, user settings). Use it after
    .claude/settings.json gains a plugin.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File scripts\bootstrap-dev.ps1

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File scripts\bootstrap-dev.ps1 -ClaudeOnly
#>
[CmdletBinding()]
param([switch]$ClaudeOnly)
$ErrorActionPreference = 'Stop'
$RepoRoot = Split-Path -Parent $PSScriptRoot

function Test-Tool([string]$Name) { [bool](Get-Command $Name -ErrorAction SilentlyContinue) }

function Update-SessionPath {
    $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' +
                [Environment]::GetEnvironmentVariable('Path', 'User')
}

function Write-Step([string]$Text) { Write-Host "`n==> $Text" -ForegroundColor Cyan }

function Assert-Succeeded([string]$What) {
    # $ErrorActionPreference does not cover a program's exit code.
    if ($LASTEXITCODE -ne 0) {
        throw "$What failed with exit code $LASTEXITCODE. Fix the error above, then run this script again."
    }
}

function Test-Command([scriptblock]$Command) {
    # Whether a program succeeds. Its error text is expected here and hidden. Under 'Stop', Windows
    # PowerShell 5.1 would end the script at the first line it writes to a redirected stderr (#344).
    $ErrorActionPreference = 'Continue'
    $global:LASTEXITCODE = $null # a program that is missing leaves the last one's exit code behind
    & $Command 2>$null | Out-Host
    $LASTEXITCODE -eq 0
}

# Long on purpose: the one thing -ClaudeOnly runs, and each block below is one step of it.
function Install-ClaudeSetup {
    # --- Claude Code CLI (the desktop app does not put `claude` on PATH by itself) ------------
    Write-Step 'Claude Code CLI'
    if (Test-Tool claude) {
        Write-Host "already installed: $(claude --version)"
    } else {
        powershell -NoProfile -ExecutionPolicy Bypass -Command 'irm https://claude.ai/install.ps1 | iex'
        Assert-Succeeded 'Installing the Claude Code CLI'
        Update-SessionPath
        $local = Join-Path $env:USERPROFILE '.local\bin'
        if ($env:Path -notlike "*$local*") { $env:Path += ";$local" }
    }

    # --- Plugins declared in .claude/settings.json --------------------------------------------
    # Trusting the folder in Claude Code also offers these; installing them here means the first
    # session already has every skill. Marketplaces go to .claude/settings.local.json (git-ignored).
    Write-Step 'Claude Code plugins (from .claude/settings.json)'
    $project = Get-Content (Join-Path $RepoRoot '.claude\settings.json') -Raw | ConvertFrom-Json
    Push-Location $RepoRoot
    try {
        $known = (claude plugin marketplace list) -join "`n"
        $marketplaces = @{ 'claude-plugins-official' = 'anthropics/claude-plugins-official' }
        foreach ($marketplace in $project.extraKnownMarketplaces.PSObject.Properties) {
            $marketplaces[$marketplace.Name] = $marketplace.Value.source.repo
        }
        foreach ($name in $marketplaces.Keys) {
            if ($known -match [regex]::Escape($name)) {
                Write-Host "marketplace already known: $name"
            } else {
                claude plugin marketplace add $marketplaces[$name] --scope local
                if ($LASTEXITCODE -ne 0) { Write-Warning "could not add marketplace $name" }
            }
        }
        foreach ($plugin in $project.enabledPlugins.PSObject.Properties) {
            if (-not $plugin.Value) { continue }
            Write-Host "installing $($plugin.Name) ..."
            claude plugin install $plugin.Name --scope project
            if ($LASTEXITCODE -ne 0) { Write-Warning "could not install $($plugin.Name)" }
        }
    } finally {
        Pop-Location
    }

    # --- Language servers used by the pyright-lsp and typescript-lsp plugins ------------------
    Write-Step 'Language servers (pyright, typescript-language-server)'
    if (Test-Tool npm) {
        foreach ($tool in @('pyright', 'typescript-language-server')) {
            if (Test-Tool $tool) { Write-Host "already installed: $tool" }
            else {
                npm install -g $tool typescript
                Assert-Succeeded "Installing $tool"
            }
        }
    } else {
        Write-Warning 'npm not found: install Node.js LTS from nodejs.org, then re-run with -ClaudeOnly'
    }

    # --- Recommended user settings (only keys you have not set yourself are added) ------------
    Write-Step 'Claude Code user settings (~/.claude/settings.json)'
    $userDir = Join-Path $env:USERPROFILE '.claude'
    $userFile = Join-Path $userDir 'settings.json'
    New-Item -ItemType Directory -Force $userDir | Out-Null
    $user = if (Test-Path $userFile) { Get-Content $userFile -Raw | ConvertFrom-Json } else { New-Object PSObject }
    $wanted = Get-Content (Join-Path $PSScriptRoot 'claude\user-settings.json') -Raw | ConvertFrom-Json
    $added = @()
    foreach ($setting in $wanted.PSObject.Properties) {
        if (-not ($user.PSObject.Properties.Name -contains $setting.Name)) {
            $user | Add-Member -NotePropertyName $setting.Name -NotePropertyValue $setting.Value
            $added += $setting.Name
        }
    }
    if ($added.Count -gt 0) {
        # UTF-8 without BOM: Windows PowerShell's -Encoding utf8 would add one
        [IO.File]::WriteAllText($userFile, ($user | ConvertTo-Json -Depth 20), (New-Object Text.UTF8Encoding $false))
        Write-Host "added: $($added -join ', ')"
    } else {
        Write-Host 'nothing to add'
    }
}

if ($ClaudeOnly) {
    Install-ClaudeSetup
    Write-Step 'Done: start a new Claude Code session (or run /reload-plugins) to load the plugins'
    return
}

# --- .env --------------------------------------------------------------------------------------
Write-Step '.env (local configuration, git-ignored)'
$envFile = Join-Path $RepoRoot '.env'
if (Test-Path $envFile) {
    Write-Host 'already present'
} else {
    Copy-Item (Join-Path $RepoRoot '.env.example') $envFile
    Write-Host 'created from .env.example: fill in any keys you need'
}

# --- GitHub CLI --------------------------------------------------------------------------------
Write-Step 'GitHub CLI (gh)'
if (Test-Tool gh) {
    Write-Host "already installed: $(gh --version | Select-Object -First 1)"
} else {
    $release = Invoke-RestMethod 'https://api.github.com/repos/cli/cli/releases/latest'
    $asset = $release.assets | Where-Object { $_.name -like '*_windows_amd64.msi' } | Select-Object -First 1
    $msi = Join-Path $env:TEMP $asset.name
    Write-Host "downloading $($asset.name) from github.com/cli/cli ..."
    Invoke-WebRequest $asset.browser_download_url -OutFile $msi
    $installer = Start-Process msiexec.exe -ArgumentList '/i', "`"$msi`"", '/passive', '/norestart' -Wait -PassThru
    # 3010: installed, and Windows wants a restart.
    if ($installer.ExitCode -notin 0, 3010) {
        throw "Installing gh failed with msiexec exit code $($installer.ExitCode). Run $msi by hand, then this script again."
    }
    Update-SessionPath
}

# --- uv + Python 3.13 --------------------------------------------------------------------------
Write-Step 'uv (Python toolchain)'
if (Test-Tool uv) {
    Write-Host "already installed: $(uv --version)"
} else {
    powershell -NoProfile -ExecutionPolicy Bypass -Command 'irm https://astral.sh/uv/install.ps1 | iex'
    Assert-Succeeded 'Installing uv'
    Update-SessionPath
}
uv python install 3.13
Assert-Succeeded 'Installing Python 3.13'

# --- Azure Developer CLI -----------------------------------------------------------------------
Write-Step 'Azure Developer CLI (azd)'
if (Test-Tool azd) {
    Write-Host "already installed: $(azd version)"
} else {
    powershell -NoProfile -ExecutionPolicy Bypass -Command "Invoke-RestMethod 'https://aka.ms/install-azd.ps1' | Invoke-Expression"
    Assert-Succeeded 'Installing azd'
    Update-SessionPath
}

# --- Bicep -------------------------------------------------------------------------------------
Write-Step 'Bicep (via Azure CLI)'
az bicep install
Assert-Succeeded 'Installing Bicep'
az bicep version

# Extensions the Azure commands in docs/guides use; installed up front so az never stops to prompt.
Write-Step 'Azure CLI extensions'
foreach ($extension in 'containerapp', 'log-analytics', 'resource-graph') {
    az extension add --name $extension --upgrade --only-show-errors
    Assert-Succeeded "Adding the Azure CLI extension $extension"
}

# --- Git hooks ---------------------------------------------------------------------------------
Write-Step 'Git pre-commit hook (scripts/check.sh --fast)'
git -C $RepoRoot config core.hooksPath .githooks
Assert-Succeeded 'Enabling the Git hooks'

# --- Sign-ins (interactive: only you can do these) --------------------------------------------
Write-Step 'GitHub sign-in'
if (-not (Test-Command { gh auth status })) {
    # repo: issues/PRs; project: GitHub Projects board; workflow: edit Actions workflows; read:packages: GHCR
    gh auth login --hostname github.com --git-protocol https --web --scopes 'repo,project,workflow,read:packages'
    Assert-Succeeded 'The GitHub sign-in'
}
gh auth setup-git   # lets plain `git push` use the gh credentials
Assert-Succeeded 'Setting up git to use the gh credentials'

Write-Step 'Azure sign-in'
if (-not (Test-Command { az account show --query '{subscription:name, user:user.name}' -o table })) {
    az login
    Assert-Succeeded 'The Azure sign-in'
}
if (-not (Test-Command { azd auth login --check-status })) {
    azd auth login
    Assert-Succeeded 'The azd sign-in'
}

Install-ClaudeSetup

Write-Step 'Done'
Write-Host 'Open a NEW terminal so PATH changes apply everywhere, then:'
Write-Host '  docker compose up --build'
Write-Host '  uv run scripts/gh/frontier.py'
