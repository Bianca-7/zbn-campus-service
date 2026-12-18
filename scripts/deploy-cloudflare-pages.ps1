$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$environmentFile = Join-Path $root '.cloudflare-pages.env'
$projectName = 'palm-campus-zbn'

if (-not (Test-Path -LiteralPath $environmentFile)) {
    throw "Missing local credentials file. Copy .cloudflare-pages.env.example to .cloudflare-pages.env and fill in the Cloudflare Pages-only API token and account ID locally. Never paste or commit the token."
}

$values = @{}
foreach ($line in [IO.File]::ReadAllLines($environmentFile)) {
    $trimmed = $line.Trim()
    if (-not $trimmed -or $trimmed.StartsWith('#')) { continue }
    $separator = $trimmed.IndexOf('=')
    if ($separator -lt 1) { throw 'Invalid .cloudflare-pages.env format. Expected KEY=value, one setting per line.' }
    $values[$trimmed.Substring(0, $separator).Trim()] = $trimmed.Substring($separator + 1).Trim()
}
$token = $values['CLOUDFLARE_API_TOKEN']
$accountId = $values['CLOUDFLARE_ACCOUNT_ID']
if (-not $token -or $token -like 'replace-with-*') { throw 'Set the real Pages-only API token in the local .cloudflare-pages.env file. Do not send it in chat.' }
if ($accountId -notmatch '^[a-fA-F0-9]{32}$') { throw 'Set the 32-character Cloudflare Account ID in the local .cloudflare-pages.env file.' }

$headers = @{ Authorization = "Bearer $token" }
$base = "https://api.cloudflare.com/client/v4/accounts/$accountId/pages/projects"
$projectUri = "$base/$projectName"
$env:CLOUDFLARE_API_TOKEN = $token
$env:CLOUDFLARE_ACCOUNT_ID = $accountId

try {
    Push-Location $root
    try {
        Write-Output 'Building the production website…'
        & npm.cmd run build
        if ($LASTEXITCODE -ne 0) { throw 'The website build failed; it has not been uploaded.' }

        try {
            $existing = Invoke-RestMethod -Uri $projectUri -Method Get -Headers $headers -TimeoutSec 20
            if (-not $existing.success) { throw 'Could not verify the existing Pages project. Confirm the account and Pages Edit permission.' }
            Write-Output "Using existing Cloudflare Pages project '$projectName'."
        }
        catch {
            $statusCode = 0
            if ($_.Exception.Response) { try { $statusCode = [int]$_.Exception.Response.StatusCode } catch {} }
            if ($statusCode -ne 404) { throw 'Could not check the Cloudflare Pages project. Verify Internet access, Account ID, and the Pages-only token.' }
            Write-Output "Creating Cloudflare Pages project '$projectName'…"
            $payload = @{ name = $projectName; production_branch = 'main' } | ConvertTo-Json -Compress
            try {
                $created = Invoke-RestMethod -Uri $base -Method Post -Headers $headers -Body $payload -ContentType 'application/json' -TimeoutSec 30
                if (-not $created.success) { throw 'Cloudflare did not confirm project creation. Check that the Pages-only token has Pages Edit permission.' }
            }
            catch { throw 'Could not create the Pages project. Check the Account ID, token scope, account Pages availability, and whether this project name is already reserved.' }
        }

        Write-Output 'Uploading the static website to Cloudflare Pages…'
        & npm.cmd exec --yes --package=wrangler@4.175.0 -- wrangler pages deploy dist --project-name $projectName --branch main
        if ($LASTEXITCODE -ne 0) { throw 'Cloudflare Pages upload failed. Check the local token scope, account project permissions, and network connection.' }
        Write-Output "Deployment complete: https://$projectName.pages.dev/"
    }
    finally { Pop-Location }
}
finally {
    Remove-Item Env:CLOUDFLARE_API_TOKEN -ErrorAction SilentlyContinue
    Remove-Item Env:CLOUDFLARE_ACCOUNT_ID -ErrorAction SilentlyContinue
    $token = $null
    $headers = $null
}
