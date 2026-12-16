# Run only against the synthetic catalog of a disposable GitHub runner.
param([Parameter(Mandatory)][string]$Executable)
$ErrorActionPreference = 'Stop'
if ($env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:GITHUB_ACTIONS -ne 'true') { throw 'Hosted Windows runner required' }
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes,System.Drawing
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class LaplaceWindow {
    [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr target,IntPtr dc,uint options);
    [DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr target,int x,int y,int w,int h,bool repaint);
}
"@
function Read-LaplaceControls {
    $window.FindAll([System.Windows.Automation.TreeScope]::Descendants,[System.Windows.Automation.Condition]::TrueCondition)
}
function Wait-LaplaceText([string]$Value) {
    for ($i=0; $i -lt 36; $i++) {
        $text = ((Read-LaplaceControls) | ForEach-Object {$_.Current.Name}) -join ' '
        if ($text.Contains($Value)) {return}
        Start-Sleep -Milliseconds 350
    }
    Write-Output $text.Substring(0,[math]::Min(1600,$text.Length))
    throw "Window did not display $Value"
}
function Invoke-LaplaceButton([string]$Label) {
    $button = Read-LaplaceControls | Where-Object { $_.Current.Name.StartsWith($Label) -and $_.Current.ControlType -eq [System.Windows.Automation.ControlType]::Button } | Select-Object -First 1
    if (!$button) {throw "Button not accessible: $Label"}
    $button.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
}
function Save-LaplaceWindow([string]$Name) {
    Start-Sleep -Milliseconds 500
    $rect = $window.Current.BoundingRectangle
    $bitmap = [System.Drawing.Bitmap]::new([int]$rect.Width,[int]$rect.Height)
    try {
        $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
        try {
            $dc = $graphics.GetHdc()
            try {$ok = [LaplaceWindow]::PrintWindow($handle,$dc,2)}
            finally {$graphics.ReleaseHdc($dc)}
        } finally {$graphics.Dispose()}
        if ($ok) { $bitmap.Save((Join-Path $out "$Name.png"),[System.Drawing.Imaging.ImageFormat]::Png) }
    } finally {$bitmap.Dispose()}
}
$out = (New-Item -ItemType Directory -Force -Path 'window-evidence').FullName
$start = [System.Diagnostics.ProcessStartInfo]::new()
$start.FileName = (Resolve-Path -LiteralPath $Executable).Path
$start.UseShellExecute = $false
$start.EnvironmentVariables['WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS']='--force-renderer-accessibility --disable-gpu'
$timer = [System.Diagnostics.Stopwatch]::StartNew()
$child = [System.Diagnostics.Process]::Start($start)
try {
    # PowerShell treats even [IntPtr]::Zero as a truthy object.
    while (!$child.HasExited -and $child.MainWindowHandle -eq [IntPtr]::Zero -and $timer.ElapsedMilliseconds -lt 15000) {
        Start-Sleep -Milliseconds 250
        $child.Refresh()
    }
    $handle = $child.MainWindowHandle
    if ($handle -eq [IntPtr]::Zero) {throw 'Laplace window unavailable'}
    $window = [System.Windows.Automation.AutomationElement]::FromHandle($handle)
    [void][LaplaceWindow]::MoveWindow($handle,0,0,1366,768,$true)
    Wait-LaplaceText 'incompatibilidade'
    Wait-LaplaceText 'reais'
    Wait-LaplaceText 'em centavos'
    Write-Output "Cold start to visible changed decision in $($timer.ElapsedMilliseconds) ms"
    Save-LaplaceWindow 'retomada'
    Invoke-LaplaceButton 'Studio'
    Wait-LaplaceText 'Impacto antes de executar'
    Invoke-LaplaceButton 'Analisar'
    Wait-LaplaceText 'api.ts'
    Wait-LaplaceText 'Fonte da decis'
    Save-LaplaceWindow 'studio'
    Write-Output 'Native UI Automation verified the changed decision and the source path in Studio.'
    # Use ASCII prefixes so the same selectors work in Windows PowerShell 5.
    Invoke-LaplaceButton 'Intelig'
    Wait-LaplaceText 'Arena de hip'
    Save-LaplaceWindow 'arena'
    Invoke-LaplaceButton 'Replay'
    Wait-LaplaceText 'Replay do projeto'
    Save-LaplaceWindow 'replay'
    Invoke-LaplaceButton 'Aprendizado'
    Wait-LaplaceText 'Regras de aprendizado'
    Save-LaplaceWindow 'aprendizado'
    Invoke-LaplaceButton 'Proatividade'
    Wait-LaplaceText 'Avaliar sinais agora'
    Save-LaplaceWindow 'proatividade'
    Invoke-LaplaceButton 'Supervis'
    Wait-LaplaceText 'Simular e criar plano'
    Save-LaplaceWindow 'planejamento'
    Invoke-LaplaceButton 'Execu'
    Wait-LaplaceText 'Agentes e worktrees'
    Save-LaplaceWindow 'execucoes'
    Invoke-LaplaceButton 'Verificadores'
    Wait-LaplaceText 'Salvar verificador'
    Save-LaplaceWindow 'verificadores'
    Write-Output 'Native UI Automation verified four Intelligence and three Supervision views.'
} finally {
    if (!$child.HasExited) {
        [void]$child.CloseMainWindow()
        if (!$child.WaitForExit(10000)) {
            $child.Kill()
            throw 'Installed desktop did not close normally'
        }
    }
    if ($child.ExitCode -ne 0) {throw "Desktop exited with $($child.ExitCode)"}
    $child.Dispose()
}
