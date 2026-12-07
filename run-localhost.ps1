param(
    [int]$Port = 8080
)

$ErrorActionPreference = "Stop"
Set-Location -Path $PSScriptRoot

function Find-JdkBin {
    $javaCmd = Get-Command java -ErrorAction SilentlyContinue
    $javacCmd = Get-Command javac -ErrorAction SilentlyContinue
    if ($javaCmd -and $javacCmd) {
        return (Split-Path -Parent $javaCmd.Source)
    }

    $candidates = @(
        (Join-Path $env:USERPROFILE ".jdks\openjdk-25.0.2\bin"),
        (Join-Path $env:USERPROFILE ".jdks\jbr-21.0.11\bin")
    )
    foreach ($dir in $candidates) {
        if ((Test-Path (Join-Path $dir "java.exe")) -and (Test-Path (Join-Path $dir "javac.exe"))) {
            return $dir
        }
    }
    throw "JDK (java.exe and javac.exe) not found in PATH or $env:USERPROFILE\.jdks"
}

$jdkBin = Find-JdkBin
$javac = Join-Path $jdkBin "javac.exe"
$java = Join-Path $jdkBin "java.exe"

if (-not (Test-Path "out")) {
    New-Item -ItemType Directory -Path "out" | Out-Null
}

Write-Host "Compiling Java sources with $javac ..."
& $javac -encoding UTF-8 -d out library\*.java
if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
}

Write-Host "Starting Library Management System at http://localhost:$Port ..."
& $java -cp out miniProject.library.LibraryWebServer $Port
