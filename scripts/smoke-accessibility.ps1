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
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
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
    $action = $null
    if ($button.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern, [ref]$action)) {
        $action.Invoke()
    } elseif ($button.TryGetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern, [ref]$action)) {
        # WebView2 can expose aria-pressed buttons as toggles.
        $action.Toggle()
    } elseif ($button.TryGetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern, [ref]$action)) {
        # A disclosure with aria-expanded may only expose ExpandCollapse.
        if ($action.Current.ExpandCollapseState -eq [System.Windows.Automation.ExpandCollapseState]::Expanded) {
            $action.Collapse()
        } else {
            $action.Expand()
        }
    } else {
        # Only the disposable runner's focused Laplace control may receive Enter.
        Add-Type -AssemblyName System.Windows.Forms
        $button.SetFocus()
        if ([LaplaceWindow]::GetForegroundWindow() -ne $handle -or !$button.Current.HasKeyboardFocus) {
            throw "Cannot confirm keyboard focus for $Label"
        }
        [System.Windows.Forms.SendKeys]::SendWait('{ENTER}')
    }
}
function Test-LaplaceForm([string]$Name) {
    # WebView2 reports screen pixels. Ignore fields clipped by the viewport.
    $frame = $window.Current.BoundingRectangle
    $edits = @(Read-LaplaceControls | Where-Object {
        $_.Current.ControlType -eq [System.Windows.Automation.ControlType]::Edit -and
        !$_.Current.IsOffscreen -and $_.Current.BoundingRectangle.Width -gt 0 -and
        $_.Current.BoundingRectangle.Top -gt $frame.Top -and
        $_.Current.BoundingRectangle.Bottom -lt ($frame.Bottom - 1)
    })
    if ($edits.Count -eq 0) {
        Write-Warning "No visible UIA edit bounds in $Name. Inspect the captured window."
        return
    }
    $min = ($edits | ForEach-Object { $_.Current.BoundingRectangle.Height } | Measure-Object -Minimum).Minimum
    Write-Output "Form $Name has $($edits.Count) visible edits, minimum height $min px."
    if ($min -lt 32) {throw "Undersized field in $Name ($min px)"}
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
        if (!$ok) { throw "Could not capture $Name" }
        $bitmap.Save((Join-Path $out "$Name.png"),[System.Drawing.Imaging.ImageFormat]::Png)
    } finally {$bitmap.Dispose()}
    if ($Name -in @('arena','replay','aprendizado','planejamento','verificadores')) {
        Test-LaplaceForm $Name
    }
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
    Wait-LaplaceText 'Abrir arquivo api.ts'
    Invoke-LaplaceButton 'Abrir arquivo api.ts'
    Wait-LaplaceText 'TypeScript'
    Wait-LaplaceText 'UTF-8'
    Wait-LaplaceText 'Fonte da decis'
    Save-LaplaceWindow 'editor'
    Invoke-LaplaceButton 'Fonte da decis'
    Wait-LaplaceText 'Disco diferente da captura'
    Save-LaplaceWindow 'studio-decision'
    Write-Output 'Native UI Automation opened api.ts in the Studio editor.'
    Invoke-LaplaceButton 'Impacto'
    Wait-LaplaceText 'Impacto antes de executar'
    Invoke-LaplaceButton 'Analisar'
    Wait-LaplaceText 'api.ts'
    Wait-LaplaceText 'Fonte da decis'
    Save-LaplaceWindow 'studio'
    Write-Output 'Native UI Automation verified the changed decision and the source path in Studio.'
    # Use ASCII prefixes so the same selectors work in Windows PowerShell 5.
    Invoke-LaplaceButton 'Agentes'
    Wait-LaplaceText 'Comparar propostas'
    Invoke-LaplaceButton 'Comparar propostas'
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
