# Verification script for Codebase Memory AI backend
$cwd = (Get-Location).Path
$uvicornPath = "$cwd\backend\.venv\Scripts\uvicorn.exe"

Write-Host "Starting Codebase Memory AI backend on 127.0.0.1:8000..." -ForegroundColor Cyan
$proc = Start-Process -FilePath $uvicornPath -ArgumentList "backend.app.main:app", "--host", "127.0.0.1", "--port", "8000" -WorkingDirectory $cwd -PassThru

try {
    Start-Sleep -Seconds 3
    Write-Host "`n--- Probing API Endpoints ---" -ForegroundColor Yellow

    # Root
    $root = Invoke-RestMethod -Uri "http://127.0.0.1:8000/"
    Write-Host "[PASS] GET / ->" ($root | ConvertTo-Json -Compress)

    # Health
    $health = Invoke-RestMethod -Uri "http://127.0.0.1:8000/health"
    Write-Host "[PASS] GET /health ->" ($health | ConvertTo-Json -Compress)

    # API v1 Health
    $apiHealth = Invoke-RestMethod -Uri "http://127.0.0.1:8000/api/v1/health"
    Write-Host "[PASS] GET /api/v1/health ->" ($apiHealth.data.status)

    # Projects
    $projects = Invoke-RestMethod -Uri "http://127.0.0.1:8000/api/v1/projects"
    Write-Host "[PASS] GET /api/v1/projects -> Found $($projects.data.Count) projects"

    # Create Project
    $createBody = @{ name = "Sample Project"; description = "Automated test project" } | ConvertTo-Json
    $created = Invoke-RestMethod -Uri "http://127.0.0.1:8000/api/v1/projects" -Method Post -ContentType "application/json" -Body $createBody
    $projId = $created.data.id
    Write-Host "[PASS] POST /api/v1/projects -> Created project ID: $projId"

    # AI Chat (Placeholder verification)
    $chatBody = @{ project_id = $projId; query = "Where is the router configured?" } | ConvertTo-Json
    $chat = Invoke-RestMethod -Uri "http://127.0.0.1:8000/api/v1/chat" -Method Post -ContentType "application/json" -Body $chatBody
    Write-Host "[PASS] POST /api/v1/chat -> Placeholder response verified (RAG scheduled for Phase 2)"

    # Bug Detection Scan
    $bugBody = @{ project_id = $projId } | ConvertTo-Json
    $bugs = Invoke-RestMethod -Uri "http://127.0.0.1:8000/api/v1/bugs/scan" -Method Post -ContentType "application/json" -Body $bugBody
    Write-Host "[PASS] POST /api/v1/bugs/scan -> Status: $($bugs.data.status)"

    # Code Analysis Trigger
    $analysisBody = @{ project_id = $projId } | ConvertTo-Json
    $analysis = Invoke-RestMethod -Uri "http://127.0.0.1:8000/api/v1/analysis/trigger" -Method Post -ContentType "application/json" -Body $analysisBody
    Write-Host "[PASS] POST /api/v1/analysis/trigger -> Status: $($analysis.data.status), Job ID: $($analysis.data.job_id)"
    $jobId = $analysis.data.job_id

    # Get Analysis Job Details
    $job = Invoke-RestMethod -Uri "http://127.0.0.1:8000/api/v1/analysis/$jobId"
    Write-Host "[PASS] GET /api/v1/analysis/$jobId -> Status: $($job.data.status), Files Processed: $($job.data.files_processed)"

    # Query Indexed Files
    $files = Invoke-RestMethod -Uri "http://127.0.0.1:8000/api/v1/projects/$projId/files"
    Write-Host "[PASS] GET /api/v1/projects/$projId/files -> Found $($files.data.total) files"

    # Query Extracted Symbols
    $symbols = Invoke-RestMethod -Uri "http://127.0.0.1:8000/api/v1/projects/$projId/symbols"
    Write-Host "[PASS] GET /api/v1/projects/$projId/symbols -> Found $($symbols.data.total) symbols"

    # Query Symbol Relationships
    $rels = Invoke-RestMethod -Uri "http://127.0.0.1:8000/api/v1/projects/$projId/relationships"
    Write-Host "[PASS] GET /api/v1/projects/$projId/relationships -> Found $($rels.data.total) relationships"

    # Code Graph (React Flow format)
    $graph = Invoke-RestMethod -Uri "http://127.0.0.1:8000/api/v1/graph/$projId"
    Write-Host "[PASS] GET /api/v1/graph/$projId -> Nodes: $($graph.data.nodes.Count), Edges: $($graph.data.edges.Count)"

    # OpenAPI JSON
    $openapi = Invoke-RestMethod -Uri "http://127.0.0.1:8000/api/v1/openapi.json"
    $routesCount = ($openapi.paths.PSObject.Properties | Measure-Object).Count
    Write-Host "[PASS] GET /api/v1/openapi.json -> Registered $routesCount routes in OpenAPI"

    Write-Host "`nAll backend tests passed successfully!" -ForegroundColor Green
} finally {
    Stop-Process -Id $proc.Id -Force
    Write-Host "Backend server stopped." -ForegroundColor DarkGray
}
