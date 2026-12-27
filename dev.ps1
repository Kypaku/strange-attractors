Set-StrictMode -Version 2.0

$callerDirectory = (Get-Location).Path
$projectDirectory = Split-Path -Parent $MyInvocation.MyCommand.Path

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    [Console]::Error.WriteLine('Error: Node.js was not found on PATH.')
    exit 1
}

if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
    [Console]::Error.WriteLine('Error: npm was not found on PATH.')
    exit 1
}

try {
    Set-Location -LiteralPath $projectDirectory

    if (-not (Test-Path -LiteralPath 'node_modules' -PathType Container)) {
        & npm install
        if ($LASTEXITCODE -ne 0) {
            [Console]::Error.WriteLine('Error: npm install failed.')
            exit $LASTEXITCODE
        }
    }

    & npm run dev '--' @args
    $devExitCode = $LASTEXITCODE
}
finally {
    Set-Location -LiteralPath $callerDirectory
}

exit $devExitCode
