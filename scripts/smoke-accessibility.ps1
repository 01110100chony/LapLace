# Only the test child in the disposable Windows runner. Never inspect other applications.
param([int] $TestProcess)
$ErrorActionPreference = 'Stop'
if ($env:RUNNER_ENVIRONMENT -ne 'github-hosted') { throw 'Hosted Windows runner required' }
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
$process = Get-Process -Id $TestProcess
if ($process.Name -ne 'laplace' -or !$process.MainWindowHandle) { throw "Laplace window unavailable ($TestProcess)" }
$window = [System.Windows.Automation.AutomationElement]::FromHandle($process.MainWindowHandle)
function Read-LaplaceControls {
    $window.FindAll([System.Windows.Automation.TreeScope]::Descendants,[System.Windows.Automation.Condition]::TrueCondition)
}
function Wait-LaplaceText([string]$Value) {
    for ($i=0; $i -lt 20; $i++) {
        $controls = @(Read-LaplaceControls)
        $text = ($controls | ForEach-Object {$_.Current.Name}) -join ' '
        if ($text.Contains($Value)) {return}
        Start-Sleep -Milliseconds 400
    }
    Write-Output $text.Substring(0,[math]::Min(1600,$text.Length))
    throw "Window did not display $Value"
}
Wait-LaplaceText 'incompatibilidade'
Wait-LaplaceText 'reais'
$studio = Read-LaplaceControls | Where-Object { $_.Current.Name -eq 'Studio' -and $_.Current.ControlType -eq [System.Windows.Automation.ControlType]::Button } | Select-Object -First 1
if (!$studio) {throw 'Studio navigation not accessible'}
$studio.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
Wait-LaplaceText 'Impacto antes de executar'
Write-Output 'Native UI Automation verified the changed decision and opened Studio.'

