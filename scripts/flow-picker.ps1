# Only the QA process and a temporary repository from the IPC fixture are eligible.
param([int]$AppId,[string]$Target)
$ErrorActionPreference='Stop'
$test = (Resolve-Path -LiteralPath $Target).Path
if(!$test.StartsWith((Join-Path ([IO.Path]::GetTempPath()) 'laplace-ipc-'),[StringComparison]::OrdinalIgnoreCase)){throw "test directory required"}
$app=Get-Process -Id $AppId
if($app.Path -ne (Resolve-Path -LiteralPath 'apps/desktop/src-tauri/target/x86_64-pc-windows-gnu/release/laplace.exe').Path){throw 'wrong target'}
Add-Type @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public class PickerWindow {
    public delegate bool WindowProc(IntPtr h, IntPtr l);
    [DllImport("user32.dll")] public static extern int GetClassName(IntPtr h, StringBuilder b, int n);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] public static extern IntPtr GetDlgItem(IntPtr h,int item);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] public static extern IntPtr SendMessage(IntPtr h,int msg,IntPtr w,string text);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h,StringBuilder text,int limit);
    [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h,int msg,IntPtr w,IntPtr l);
    [DllImport("user32.dll")] public static extern bool EnumWindows(WindowProc fn, IntPtr param);
    [DllImport("user32.dll")] public static extern int GetWindowThreadProcessId(IntPtr window,out int pid);
    [DllImport("user32.dll")] public static extern bool IsWindowEnabled(IntPtr window);
    public static IntPtr Find(int targetPid){
      IntPtr found=IntPtr.Zero;
      EnumWindows((h,l)=>{
        int pid; GetWindowThreadProcessId(h,out pid);
        if(pid!=targetPid || !IsWindowVisible(h))return true;
        var b=new StringBuilder(100);
        GetClassName(h,b,100);
        if(b.ToString()!="#32770")return true;
        GetWindowText(h,b,100);
        if(b.ToString().StartsWith("Selecionar reposit") || b.ToString().StartsWith("Relocalizar reposit")){
          if(IsWindowEnabled(h) && GetDlgItem(h,1152)!=IntPtr.Zero && GetDlgItem(h,1)!=IntPtr.Zero)found=h;
        }
        return true;
      },IntPtr.Zero);
      return found;
    }
    public static void Submit(IntPtr dialog,string value){
      IntPtr field=GetDlgItem(dialog,1152),button=GetDlgItem(dialog,1);
      if(field==IntPtr.Zero || button==IntPtr.Zero) throw new Exception("Missing picker field");
      if(SendMessage(field,12,IntPtr.Zero,value)==IntPtr.Zero)throw new Exception("Picker rejected test path");
      if(!PostMessage(button,245,IntPtr.Zero,IntPtr.Zero)) throw new Exception("Picker not submitted");
    }
}
"@
for($i=0;$i -lt 100;$i++){
  if($app.HasExited){throw 'QA process exited'}
  $dialog=[PickerWindow]::Find($AppId)
  if($dialog -ne [IntPtr]::Zero){
    [PickerWindow]::Submit($dialog,$test)
    exit 0
  }
  Start-Sleep -Milliseconds 150
}
throw 'Native picker not found'
