# Build the Windows NSIS installer with the portable LLVM-MinGW toolchain.
# The project intentionally avoids a machine-wide Visual Studio install.
$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$llvm = $env:LLVM_MINGW
if (-not $llvm) {
    $candidate = Get-ChildItem "$env:LOCALAPPDATA\Microsoft\WinGet\Packages" -Directory |
        Where-Object Name -match "LLVM-MinGW" |
        Select-Object -First 1
    if ($candidate) {
        $inner = Get-ChildItem $candidate.FullName -Directory -Filter "llvm-mingw-*" |
            Select-Object -First 1
        if ($inner) { $llvm = Join-Path $inner.FullName "bin" }
    }
}
if (-not $llvm -or -not (Test-Path (Join-Path $llvm "x86_64-w64-mingw32-gcc.exe"))) {
    throw "LLVM-MinGW not found. Set LLVM_MINGW to its bin directory."
}

$shim = Join-Path $root ".toolchain\mingw-lib"
New-Item -ItemType Directory -Force -Path $shim | Out-Null
$builtins = Get-ChildItem (Split-Path $llvm -Parent) -Recurse -Filter "libclang_rt.builtins-x86_64.a" |
    Select-Object -First 1
$unwind = Join-Path (Split-Path $llvm -Parent) "x86_64-w64-mingw32\lib\libunwind.a"
if (-not $builtins -or -not (Test-Path $unwind)) {
    throw "LLVM-MinGW runtime libraries not found."
}
Copy-Item $builtins.FullName (Join-Path $shim "libgcc.a") -Force
Copy-Item $unwind (Join-Path $shim "libgcc_eh.a") -Force

$env:Path = "$env:USERPROFILE\.cargo\bin;$llvm;$env:Path"
$env:CC_x86_64_pc_windows_gnu = Join-Path $llvm "x86_64-w64-mingw32-gcc.exe"
$env:CXX_x86_64_pc_windows_gnu = Join-Path $llvm "x86_64-w64-mingw32-g++.exe"
$env:AR_x86_64_pc_windows_gnu = Join-Path $llvm "x86_64-w64-mingw32-ar.exe"
$env:CARGO_TARGET_X86_64_PC_WINDOWS_GNU_LINKER = $env:CC_x86_64_pc_windows_gnu
$env:WINDRES = Join-Path $llvm "windres.exe"
$env:LIBRARY_PATH = $shim
$env:RUSTFLAGS = "-L native=$shim"
$env:RUSTUP_TOOLCHAIN = "stable-x86_64-pc-windows-gnu"

Write-Host "Building Catz for Windows with $llvm"
npx tauri build --target x86_64-pc-windows-gnu --bundles nsis
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$bundle = Join-Path $root "src-tauri\target\x86_64-pc-windows-gnu\release\bundle\nsis"
$version = (Get-Content -Raw -LiteralPath (Join-Path $root "package.json") | ConvertFrom-Json).version
$installer = Join-Path $bundle "Catz_${version}_x64-setup.exe"
Get-Item -LiteralPath $installer | Select-Object Name, Length, LastWriteTime
