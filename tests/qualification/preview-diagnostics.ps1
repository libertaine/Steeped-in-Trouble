param(
  [Parameter(Mandatory)][int]$Port,
  [Parameter(Mandatory)][string]$Since,
  [switch]$Metadata
)

$ErrorActionPreference = 'Stop'
$result = [ordered]@{ diagnosticErrors = @() }

function Read-Diagnostic([string]$Key, [scriptblock]$Probe) {
  try { $result[$Key] = & $Probe }
  catch { $result.diagnosticErrors += "${Key}: $($_.Exception.Message)" }
}

function Get-StateCounts($Connections) {
  $counts = @{}
  foreach ($group in $Connections | Group-Object State) { $counts[$group.Name] = $group.Count }
  return $counts
}

$connections = @()
try { $connections = @(Get-NetTCPConnection) }
catch { $result.diagnosticErrors += "TCP connections: $($_.Exception.Message)" }
if ($connections.Count) {
  $preview = @($connections | Where-Object { $_.LocalPort -eq $Port -or $_.RemotePort -eq $Port })
  $result.tcpStates = Get-StateCounts $connections
  $result.previewStates = Get-StateCounts $preview
  $result.listeners = @(foreach ($listener in $preview | Where-Object State -eq Listen) {
    $owner = $listener.OwningProcess
    $process = Get-Process -Id $owner -ErrorAction SilentlyContinue
    @{
      address = "$($listener.LocalAddress):$Port"
      pid = $owner
      process = $process.ProcessName
      cpuSeconds = $process.CPU
      workingSetBytes = $process.WorkingSet64
      started = if ($process.StartTime) { $process.StartTime.ToUniversalTime().ToString('o') }
    }
  })
}

Read-Diagnostic 'event4231' {
  try {
    @(Get-WinEvent -FilterHashtable @{
      LogName = 'System'; ProviderName = 'Tcpip'; Id = 4231; StartTime = ([datetimeoffset]::Parse($Since)).LocalDateTime
    } -MaxEvents 10 | ForEach-Object { @{ timestamp = $_.TimeCreated.ToUniversalTime().ToString('o'); id = $_.Id } })
  } catch {
    if ($_.FullyQualifiedErrorId -notlike 'NoMatchingEventsFound*') { throw }
  }
}
if ($result.Contains('event4231')) {
  $result.event4231 = @($result.event4231 | Where-Object { $_.id -eq 4231 })
}

if ($Metadata) {
  foreach ($family in 'ipv4','ipv6') {
    Read-Diagnostic $family {
      $range = netsh.exe int $family show dynamicport tcp
      if ($LASTEXITCODE -ne 0) { throw "netsh exited with $LASTEXITCODE" }
      ($range -join "`n").Trim()
    }
  }
  Read-Diagnostic 'localhostRecords' {
    @(Resolve-DnsName localhost -ErrorAction Stop | Where-Object IPAddress |
      Select-Object Type, IPAddress)
  }
}

$result | ConvertTo-Json -Depth 5 -Compress
