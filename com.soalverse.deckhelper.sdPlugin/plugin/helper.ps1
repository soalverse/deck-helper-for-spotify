# Talks to Windows for the plugin: reads and controls Spotify's media session, mutes Spotify, and
# draws covers and song titles. One JSON request per line in, one JSON answer per line out.
# It ends by itself when the plugin closes. PowerShell ignores case in names, so $p and $P are the same.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false
Add-Type -AssemblyName System.Runtime.WindowsRuntime, System.Drawing
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
$asStream = [System.IO.WindowsRuntimeStreamExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsStreamForRead' -and $_.GetParameters().Count -eq 1 } | Select-Object -First 1
$ManagerType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType=WindowsRuntime]
$PropsType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties, Windows.Media.Control, ContentType=WindowsRuntime]
$StreamType = [Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType=WindowsRuntime]
$RepeatType = [Windows.Media.MediaPlaybackAutoRepeatMode, Windows.Media, ContentType=WindowsRuntime]

function Wait-Op($op, $type) {
  $task = $asTask.MakeGenericMethod($type).Invoke($null, @($op))
  if (-not $task.Wait(4000)) { throw 'Windows did not answer in time' }
  $task.Result
}
$manager = Wait-Op ($ManagerType::RequestAsync()) $ManagerType
function Find-Spotify { @($manager.GetSessions()) | Where-Object { $_.SourceAppUserModelId -like '*spotify*' } | Select-Object -First 1 }

# Windows keeps a separate volume for each app, so muting here leaves everything else alone.
$volumeCode = @'
using System; using System.Collections.Generic; using System.Diagnostics; using System.Runtime.InteropServices;
namespace DeckHelper {
  [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class Enumerator {}
  [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IDevices { int Active(int flow, int mask, out IDeviceList list); }
  [ComImport, Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IDeviceList { int Count(out int n); int Get(int i, out IDevice device); }
  [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IDevice { int Activate(ref Guid id, int context, IntPtr options, [MarshalAs(UnmanagedType.IUnknown)] out object made); }
  [ComImport, Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IManager { int A(IntPtr g, int f, out IntPtr s); int B(IntPtr g, int f, out IntPtr v); int Sessions(out ISessionList list); }
  [ComImport, Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface ISessionList { int Count(out int n); int Get(int i, out ISession session); }
  [ComImport, Guid("BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface ISession { int A(out int s); int B(out IntPtr p); int C(IntPtr p, IntPtr g); int D(out IntPtr p); int E(IntPtr p, IntPtr g); int F(out Guid g); int G(IntPtr g, IntPtr x); int H(IntPtr n); int I(IntPtr n); int J(out IntPtr p); int K(out IntPtr p); int ProcessId(out uint id); }
  [ComImport, Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IVolume { int A(float v, IntPtr c); int B(out float v); int SetMute([MarshalAs(UnmanagedType.Bool)] bool muted, IntPtr c); int GetMute([MarshalAs(UnmanagedType.Bool)] out bool muted); }
  public static class Volume {
    static List<IVolume> Spotify() {
      var found = new List<IVolume>(); IDeviceList devices; int count;
      ((IDevices)new Enumerator()).Active(0, 1, out devices); devices.Count(out count);
      for (int i = 0; i < count; i++) {
        IDevice device; object made; ISessionList sessions; int n; var id = typeof(IManager).GUID;
        devices.Get(i, out device);
        if (device.Activate(ref id, 23, IntPtr.Zero, out made) != 0 || made == null) continue;
        if (((IManager)made).Sessions(out sessions) != 0) continue;
        sessions.Count(out n);
        for (int k = 0; k < n; k++) {
          ISession session; uint process; sessions.Get(k, out session); session.ProcessId(out process);
          try { using (var owner = Process.GetProcessById((int)process)) if (owner.ProcessName == "Spotify") found.Add((IVolume)session); } catch (ArgumentException) {} catch (InvalidOperationException) {}
        }
      }
      return found;
    }
    // null = Spotify hasn't made a sound yet, so Windows has nothing to mute.
    public static bool? Muted() { var all = Spotify(); if (all.Count == 0) return null; bool muted; foreach (var v in all) { v.GetMute(out muted); if (!muted) return false; } return true; }
    public static bool? Toggle() { var now = Muted(); if (now == null) return null; foreach (var v in Spotify()) v.SetMute(!now.Value, IntPtr.Zero); return !now.Value; }
  }
}
'@
$script:volumeReady = $false
function Use-Volume { if (-not $script:volumeReady) { Add-Type -TypeDefinition $volumeCode; $script:volumeReady = $true } }

$KEY = 144
function ConvertTo-Png($bitmap) {
  $memory = New-Object IO.MemoryStream
  $bitmap.Save($memory, [Drawing.Imaging.ImageFormat]::Png)
  'data:image/png;base64,' + [Convert]::ToBase64String($memory.ToArray())
}
# Fits a picture on a key. Nothing is cropped: a wide picture gets black bars.
function Format-Cover($stream) {
  $picture = [Drawing.Image]::FromStream($stream)
  $canvas = New-Object Drawing.Bitmap $KEY, $KEY
  $g = [Drawing.Graphics]::FromImage($canvas)
  try {
    $g.Clear([Drawing.Color]::Black)
    $g.InterpolationMode = 'HighQualityBicubic'; $g.PixelOffsetMode = 'HighQuality'
    $scale = [Math]::Min($KEY / $picture.Width, $KEY / $picture.Height)
    $w = $picture.Width * $scale; $h = $picture.Height * $scale
    $g.DrawImage($picture, [single](($KEY - $w) / 2), [single](($KEY - $h) / 2), [single]$w, [single]$h)
    ConvertTo-Png $canvas
  } finally { $g.Dispose(); $canvas.Dispose(); $picture.Dispose() }
}
# The biggest lettering that fits, in any language. Only very long names end in dots.
function Format-Title($title, $artist) {
  $canvas = New-Object Drawing.Bitmap $KEY, $KEY
  $g = [Drawing.Graphics]::FromImage($canvas)
  $layout = New-Object Drawing.StringFormat
  $layout.Alignment = 'Center'; $layout.Trimming = 'EllipsisCharacter'
  $width = 134
  try {
    $g.TextRenderingHint = 'AntiAliasGridFit'
    $g.Clear([Drawing.Color]::FromArgb(20, 20, 22))
    $room = if ($artist) { 100 } else { 132 }
    foreach ($size in 28, 25, 22, 20, 18) {
      if ($font) { $font.Dispose() }
      $font = New-Object Drawing.Font 'Segoe UI', $size, ([Drawing.FontStyle]::Bold), ([Drawing.GraphicsUnit]::Pixel)
      $box = $g.MeasureString($title, $font, $width, $layout)
      $widest = ($title -split '\s+' | ForEach-Object { $g.MeasureString($_, $font).Width } | Measure-Object -Maximum).Maximum
      if ($box.Height -le $room -and $widest -le $width) { break }
    }
    $height = [Math]::Min([Math]::Ceiling($box.Height), $room)
    $small = New-Object Drawing.Font 'Segoe UI', 19, ([Drawing.FontStyle]::Regular), ([Drawing.GraphicsUnit]::Pixel)
    $line = if ($artist) { 27 } else { 0 }
    $top = ($KEY - $height - $line) / 2
    $grey = New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb(165, 165, 172))
    $g.DrawString($title, $font, [Drawing.Brushes]::White, (New-Object Drawing.RectangleF 5, $top, $width, $height), $layout)
    if ($artist) { $layout.FormatFlags = 'NoWrap'; $g.DrawString($artist, $small, $grey, (New-Object Drawing.RectangleF 5, ($top + $height), $width, $line), $layout) }
    ConvertTo-Png $canvas
  } finally { $g.Dispose(); $canvas.Dispose() }
}

function Invoke-Request($request) {
  if ($request.cmd -eq 'title') { return @{ image = Format-Title $request.title $request.artist } }
  if ($request.cmd -eq 'picture') { return @{ image = Format-Cover (New-Object IO.MemoryStream @(, [Convert]::FromBase64String($request.data))) } }
  if ($request.cmd -eq 'mute') { Use-Volume; $muted = [DeckHelper.Volume]::Toggle(); return @{ ok = ($null -ne $muted); muted = [bool]$muted } }
  $session = Find-Spotify
  if (-not $session) { return @{ open = $false; ok = $false } }
  $done = switch ($request.cmd) {
    'state' {
      $info = $session.GetPlaybackInfo(); $time = $session.GetTimelineProperties()
      $song = Wait-Op ($session.TryGetMediaPropertiesAsync()) $PropsType
      $answer = @{ open = $true; playing = ("$($info.PlaybackStatus)" -eq 'Playing'); shuffle = [bool]$info.IsShuffleActive; repeat = "$($info.AutoRepeatMode)"
        title = "$($song.Title)"; artist = "$($song.Artist)"; position = $time.Position.TotalSeconds; length = $time.EndTime.TotalSeconds; at = $time.LastUpdatedTime.ToUnixTimeMilliseconds() }
      if ($request.volume) { Use-Volume; $answer.muted = [bool][DeckHelper.Volume]::Muted() }
      return $answer
    }
    'cover' {
      $song = Wait-Op ($session.TryGetMediaPropertiesAsync()) $PropsType
      if (-not $song.Thumbnail) { return @{ image = $null } }
      $stream = $asStream.Invoke($null, @((Wait-Op ($song.Thumbnail.OpenReadAsync()) $StreamType)))
      try {
        $memory = New-Object IO.MemoryStream
        $stream.CopyTo($memory); $memory.Position = 0
        return @{ image = Format-Cover $memory }
      } finally { $stream.Dispose() }
    }
    'play' { $session.TryPlayAsync() }
    'toggle' { $session.TryTogglePlayPauseAsync() }
    'next' { $session.TrySkipNextAsync() }
    'previous' { $session.TrySkipPreviousAsync() }
    'seek' { $session.TryChangePlaybackPositionAsync([long]([double]$request.to * 10000000)) }
    'shuffle' { $session.TryChangeShuffleActiveAsync([bool]$request.to) }
    'repeat' { $session.TryChangeAutoRepeatModeAsync($RepeatType::"$($request.to)") }
    default { throw 'unknown request' }
  }
  @{ ok = (Wait-Op $done ([bool])) }
}

[Console]::Out.WriteLine('{"ready":true}')
while ($null -ne ($line = [Console]::In.ReadLine())) {
  $id = 0
  try { $request = $line | ConvertFrom-Json; $id = $request.id; $answer = Invoke-Request $request } catch { $answer = @{ error = "$($_.Exception.Message)" } }
  $answer.id = $id
  [Console]::Out.WriteLine(($answer | ConvertTo-Json -Compress))
}
