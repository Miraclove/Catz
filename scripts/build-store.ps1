[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [ValidatePattern('^[A-Za-z0-9.-]{3,50}$')]
    [string]$PackageName,

    [Parameter(Mandatory)]
    [ValidateNotNullOrEmpty()]
    [string]$Publisher,

    [Parameter(Mandatory)]
    [ValidateNotNullOrEmpty()]
    [string]$PublisherDisplayName,

    [ValidateNotNullOrEmpty()]
    [string]$AppDisplayName = 'Catz'
)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$native = Join-Path $repo 'src-tauri'
$target = 'x86_64-pc-windows-msvc'
$config = Get-Content (Join-Path $native 'tauri.conf.json') -Raw | ConvertFrom-Json
$appVersion = [version]$config.version

# The Store requires a nonzero major version and reserves the fourth field.
$storeMajor = $appVersion.Major + 1
if ($storeMajor -gt 65535 -or $appVersion.Minor -gt 65535 -or $appVersion.Build -lt 0 -or $appVersion.Build -gt 65535) {
    throw "Catz version $appVersion does not fit the Microsoft Store version fields."
}
$packageVersion = "$storeMajor.$($appVersion.Minor).$($appVersion.Build).0"

$sdkBin = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10\bin'
$makeAppx = Get-ChildItem -LiteralPath $sdkBin -Directory |
    Where-Object { $_.Name -match '^\d+\.\d+\.\d+\.\d+$' -and (Test-Path (Join-Path $_.FullName 'x64\makeappx.exe')) } |
    Sort-Object { [version]$_.Name } -Descending |
    Select-Object -First 1 |
    ForEach-Object { Join-Path $_.FullName 'x64\makeappx.exe' }
if (-not $makeAppx) {
    throw 'Install the Windows SDK that includes MakeAppx.exe.'
}

$staging = Join-Path ([System.IO.Path]::GetTempPath()) "catz-msix-$([guid]::NewGuid())"
$previousChannel = $env:CATZ_DISTRIBUTION_CHANNEL
Push-Location $repo
try {
    $env:CATZ_DISTRIBUTION_CHANNEL = 'microsoft-store'
    npm run tauri build -- --ci --target $target --no-bundle -- --locked
    if ($LASTEXITCODE -ne 0) { throw "Tauri build failed with exit code $LASTEXITCODE." }

    $assets = New-Item -ItemType Directory -Path (Join-Path $staging 'Assets') -Force
    $release = Join-Path $native "target\$target\release"
    Copy-Item -LiteralPath (Join-Path $release 'catz.exe') -Destination $staging
    foreach ($logo in 'StoreLogo.png', 'Square150x150Logo.png', 'Square44x44Logo.png') {
        Copy-Item -LiteralPath (Join-Path $native "icons\$logo") -Destination $assets.FullName
    }

    $manifest = [xml](Get-Content (Join-Path $native 'msix\AppxManifest.xml') -Raw)
    $namespaces = [System.Xml.XmlNamespaceManager]::new($manifest.NameTable)
    $namespaces.AddNamespace('appx', $manifest.DocumentElement.NamespaceURI)
    $namespaces.AddNamespace('uap', 'http://schemas.microsoft.com/appx/manifest/uap/windows10')
    $namespaces.AddNamespace('desktop', 'http://schemas.microsoft.com/appx/manifest/desktop/windows10')
    $identity = $manifest.SelectSingleNode('/appx:Package/appx:Identity', $namespaces)
    $identity.SetAttribute('Name', $PackageName)
    $identity.SetAttribute('Publisher', $Publisher)
    $identity.SetAttribute('Version', $packageVersion)
    $manifest.SelectSingleNode('//appx:PublisherDisplayName', $namespaces).InnerText = $PublisherDisplayName
    $manifest.SelectSingleNode('//appx:DisplayName', $namespaces).InnerText = $AppDisplayName
    $manifest.SelectSingleNode('//uap:VisualElements', $namespaces).SetAttribute('DisplayName', $AppDisplayName)
    $manifest.SelectSingleNode('//desktop:StartupTask', $namespaces).SetAttribute('DisplayName', $AppDisplayName)
    $manifest.Save((Join-Path $staging 'AppxManifest.xml'))

    $output = New-Item -ItemType Directory -Path (Join-Path $repo '.tmp\store') -Force
    $package = Join-Path $output.FullName "Catz_$($appVersion)_x64.msix"
    & $makeAppx pack /d $staging /p $package /o
    if ($LASTEXITCODE -ne 0) { throw "MakeAppx failed with exit code $LASTEXITCODE." }
    Write-Host "Built $package with MSIX identity $PackageName ($packageVersion)."
} finally {
    $env:CATZ_DISTRIBUTION_CHANNEL = $previousChannel
    Pop-Location
    if (Test-Path -LiteralPath $staging) {
        Remove-Item -LiteralPath $staging -Recurse -Force
    }
}
