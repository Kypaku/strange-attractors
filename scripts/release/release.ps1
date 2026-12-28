<#
  Выпуск SA2027. DryRun ничего не записывает, не создаёт тег и не отправляет.
  -SkipSite пропускает локальное обновление репозитория сайта: его опубликует CI.
  Перед тегом и каждым push скрипт запрашивает отдельное подтверждение.
#>
param(
  [string]$Version = '',
  [switch]$DryRun,
  [switch]$SkipSite
)

$repo = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$site = Join-Path (Split-Path $repo -Parent) 'kypaku.github.io'
$siteFolder = 'pages/sa2027'
$liveUrl = 'https://kypaku.github.io/pages/sa2027/'
$ciUrl = 'https://github.com/Kypaku/strange-attractors/actions'

function Fail([string]$message) {
  Write-Host ''
  Write-Host "ОШИБКА: $message" -ForegroundColor Red
  exit 1
}

function Show-Step([string]$title) {
  Write-Host ''
  Write-Host $title -ForegroundColor Cyan
}

function Invoke-Check([string]$command, [scriptblock]$action) {
  Write-Host "  > $command" -ForegroundColor DarkGray
  $global:LASTEXITCODE = 0
  & $action
  if ($LASTEXITCODE -ne 0) {
    Fail "$command завершился с кодом $LASTEXITCODE"
  }
}

function Invoke-Write([string]$command, [scriptblock]$action) {
  if ($DryRun) {
    Write-Host "  (DryRun, не выполняется) $command" -ForegroundColor Yellow
    return
  }
  Invoke-Check $command $action
}

function Confirm-Write([string]$question) {
  if ($DryRun) {
    Write-Host "  (DryRun, не спрашивается) $question" -ForegroundColor Yellow
    return $true
  }
  $answer = [string](Read-Host "$question (да/нет)")
  if (@('да', 'д', 'yes', 'y') -notcontains $answer.Trim().ToLower()) {
    Fail 'выпуск отменён пользователем'
  }
  return $true
}

function Get-Dirty([string]$directory) {
  $global:LASTEXITCODE = 0
  $lines = @(git -C $directory --no-optional-locks status --porcelain)
  if ($LASTEXITCODE -ne 0) {
    Fail "git status не сработал в $directory"
  }
  return @($lines | Where-Object { $_ })
}

Set-Location $repo
if ($DryRun) {
  Write-Host 'DryRun: только проверки; ни файлов, ни тегов, ни push не будет.' -ForegroundColor Yellow
}
if ($SkipSite) {
  Write-Host 'SkipSite: сайт публикует job deploy-site после тега.' -ForegroundColor Yellow
}

Show-Step '[1/10] Проверяю ветку и чистоту исходного репозитория'
$branch = (git -C $repo rev-parse --abbrev-ref HEAD)
if ($LASTEXITCODE -ne 0) {
  Fail 'не удалось определить текущую ветку'
}
if ($branch -ne 'main') {
  Fail "текущая ветка '$branch'; выпускать нужно с main"
}
$dirty = Get-Dirty $repo
if ($dirty.Count -gt 0) {
  $dirty | ForEach-Object { Write-Host "  $_" }
  Fail 'в исходном репозитории есть незакоммиченные изменения'
}

Show-Step '[2/10] Проверяю версию и журнал изменений'
try {
  $package = Get-Content (Join-Path $repo 'package.json') -Raw -ErrorAction Stop | ConvertFrom-Json
} catch {
  Fail "не удалось прочитать package.json: $($_.Exception.Message)"
}
$packageVersion = [string]$package.version
if ($Version -eq '') {
  $Version = $packageVersion
}
if ($Version -notmatch '^\d+\.\d+\.\d+$' -or $Version -ne $packageVersion) {
  Fail "package.json содержит версию $packageVersion, а запрошена '$Version'"
}
$tag = "v$Version"
$changelog = Join-Path $repo 'docs\CHANGELOG.md'
if (-not (Test-Path $changelog)) {
  Fail 'нет docs/CHANGELOG.md'
}
if (-not (Select-String -Path $changelog -Pattern ('^## ' + [regex]::Escape($Version) + '(\s|$)') -Encoding UTF8)) {
  Fail "в CHANGELOG.md нет раздела '## $Version — <date>'"
}

Show-Step "[3/10] Проверяю, что тега $tag ещё нет"
$localTag = @(git -C $repo tag -l $tag)
if (($localTag | Where-Object { $_ -eq $tag }).Count -gt 0) {
  Fail "тег $tag уже существует локально"
}
$remoteTag = @(git -C $repo ls-remote --tags origin "refs/tags/$tag")
if ($LASTEXITCODE -ne 0) {
  Write-Host '  ВНИМАНИЕ: origin не отвечает; тег проверен только локально.' -ForegroundColor Yellow
} elseif (($remoteTag | Where-Object { $_ }).Count -gt 0) {
  Fail "тег $tag уже существует на origin"
}

Show-Step '[4/10] Проверяю репозиторий сайта'
if ($SkipSite) {
  Write-Host '  пропущено (-SkipSite)'
} else {
  if (-not (Test-Path (Join-Path $site '.git'))) {
    Fail "репозиторий сайта не найден: $site"
  }
  $siteDirty = Get-Dirty $site
  if ($siteDirty.Count -gt 0) {
    $siteDirty | ForEach-Object { Write-Host "  $_" }
    Fail 'в репозитории сайта есть незакоммиченные изменения'
  }
  $siteBranch = (git -C $site rev-parse --abbrev-ref HEAD)
  $null = git -C $site rev-parse --abbrev-ref '@{u}'
  if ($LASTEXITCODE -ne 0) {
    Fail "у ветки '$siteBranch' нет upstream"
  }
}

Show-Step '[5/10] lint, тесты и сборка'
Invoke-Check 'npm run lint' { npm.cmd run lint }
Invoke-Check 'npm test' { npm.cmd test }
if ($SkipSite) {
  Invoke-Write 'npm run build' { npm.cmd run build }
} elseif ($DryRun -and (Test-Path (Join-Path $repo 'dist\index.html'))) {
  Invoke-Check 'npm run release -- --dry-run' { npm.cmd run release -- --dry-run }
} else {
  Invoke-Write 'npm run release' { npm.cmd run release }
}

if (-not $SkipSite -and -not $DryRun) {
  Show-Step '[6/10] Проверяю границы изменений сайта'
  $siteChanges = @(Get-Dirty $site)
  $outside = @($siteChanges | Where-Object {
    $_.Substring(3).Trim('"') -notlike "$siteFolder/*"
  })
  if ($outside.Count -gt 0) {
    $outside | ForEach-Object { Write-Host "  $_" }
    Fail "обнаружены изменения вне $siteFolder"
  }
}

Show-Step '[7/10] Подтверждение тега и push исходного репозитория'
Confirm-Write "Создать тег $tag, push main и push $tag"
Invoke-Write "git tag -a $tag -m `"sa2027 $tag`"" {
  git -C $repo tag -a $tag -m "sa2027 $tag"
}
Confirm-Write 'Выполнить git push origin main'
Invoke-Write 'git push origin main' { git -C $repo push origin main }
Confirm-Write "Выполнить git push origin $tag"
Invoke-Write "git push origin $tag" { git -C $repo push origin $tag }

Show-Step '[8/10] Публикация сайта'
if ($SkipSite) {
  Write-Host '  пропущено: сайт опубликует CI'
} elseif (-not $DryRun -and $siteChanges.Count -eq 0) {
  Write-Host '  сборка не изменила сайт'
} else {
  $stamp = Get-Date -Format 'yyyy-MM-dd HH:mm'
  $message = "sa2027: publish build $tag $stamp"
  Confirm-Write "Закоммитить изменения в $siteFolder"
  Invoke-Write "git add -A -- $siteFolder" {
    git -C $site add -A -- $siteFolder
  }
  Invoke-Write "git commit -m `"$message`"" {
    git -C $site commit -m $message
  }
  Confirm-Write 'Выполнить push репозитория сайта'
  Invoke-Write 'git push' { git -C $site push }
}

Show-Step '[9/10] CI и адрес страницы'
Write-Host "  CI: $ciUrl"
Write-Host "  Сайт: $liveUrl"

Show-Step '[10/10] Завершение'
if ($DryRun) {
  Write-Host 'DryRun завершён успешно.' -ForegroundColor Green
} else {
  Write-Host "Готово: $tag выпущен." -ForegroundColor Green
}
