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

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File scripts\bootstrap-dev.ps1
#>
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'

function Test-Tool([string]$Name) { [bool](Get-Command $Name -ErrorAction SilentlyContinue) }

function Update-SessionPath {
    $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' +
                [Environment]::GetEnvironmentVariable('Path', 'User')
}

function Write-Step([string]$Text) { Write-Host "`n==> $Text" -ForegroundColor Cyan }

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
    Start-Process msiexec.exe -ArgumentList '/i', "`"$msi`"", '/passive', '/norestart' -Wait
    Update-SessionPath
}

# --- uv + Python 3.13 --------------------------------------------------------------------------
Write-Step 'uv (Python toolchain)'
if (Test-Tool uv) {
    Write-Host "already installed: $(uv --version)"
} else {
    powershell -NoProfile -ExecutionPolicy Bypass -Command 'irm https://astral.sh/uv/install.ps1 | iex'
    Update-SessionPath
}
uv python install 3.13

# --- Azure Developer CLI -----------------------------------------------------------------------
Write-Step 'Azure Developer CLI (azd)'
if (Test-Tool azd) {
    Write-Host "already installed: $(azd version)"
} else {
    powershell -NoProfile -ExecutionPolicy Bypass -Command "Invoke-RestMethod 'https://aka.ms/install-azd.ps1' | Invoke-Expression"
    Update-SessionPath
}

# --- Bicep -------------------------------------------------------------------------------------
Write-Step 'Bicep (via Azure CLI)'
az bicep install
az bicep version

# --- Sign-ins (interactive: only you can do these) --------------------------------------------
Write-Step 'GitHub sign-in'
gh auth status 2>$null
if ($LASTEXITCODE -ne 0) {
    # repo: issues/PRs; project: GitHub Projects board; workflow: edit Actions workflows; read:packages: GHCR
    gh auth login --hostname github.com --git-protocol https --web --scopes 'repo,project,workflow,read:packages'
}
gh auth setup-git   # lets plain `git push` use the gh credentials

Write-Step 'Azure sign-in'
az account show --query '{subscription:name, user:user.name}' -o table 2>$null
if ($LASTEXITCODE -ne 0) { az login }
azd auth login --check-status 2>$null
if ($LASTEXITCODE -ne 0) { azd auth login }

Write-Step 'Done'
Write-Host 'Open a NEW terminal so PATH changes apply everywhere, then:'
Write-Host '  docker compose up --build'
Write-Host '  uv run scripts/gh/frontier.py'
