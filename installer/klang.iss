; Klang (formerly Soundroom) - Custom Dark Windows Installer (Inno Setup 6.7+)
; Preserves extraResources (assets/ambience/** + CREDITS.md), yt-dlp/ffmpeg resolution,
; Russian/Latin physical keycode shortcuts, and user config in %APPDATA%\soundroom.

#ifndef AppVersion
  #define AppVersion "4.0.0"
#endif

#ifndef SourceDir
  #define SourceDir "..\release\win-unpacked"
#endif

#ifndef OutputDir
  #define OutputDir "..\release"
#endif

#ifndef BundledBinDir
  #define BundledBinDir "..\resources\bin"
#endif

#define HaveYtdlp FileExists(AddBackslash(BundledBinDir) + "yt-dlp.exe")
#define HaveFfmpeg FileExists(AddBackslash(BundledBinDir) + "ffmpeg.exe")

#define AppName "Klang"
#define LegacyAppName "Soundroom"
#define AppExeName "Klang.exe"
#define UserDataFolder "soundroom"

[Setup]
AppId={{8E4F2C1A-6B7D-4A9E-9F12-3C5D7E8A1B20}
AppName={#AppName}
AppVerName={#AppName} {#AppVersion}
AppVersion={#AppVersion}
AppPublisher={#AppName}
AppComments={#AppName} (formerly {#LegacyAppName}) desktop music & ambience player
DefaultDirName={autopf}\{#AppName}
DefaultGroupName={#AppName}
DisableProgramGroupPage=auto
AllowNoIcons=yes
OutputDir={#OutputDir}
OutputBaseFilename=Klang-Setup-{#AppVersion}
SetupIconFile=klang.ico
UninstallDisplayIcon={app}\klang.ico
UninstallDisplayName={#AppName} {#AppVersion}
Compression=lzma2/normal
SolidCompression=yes
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
CloseApplications=yes
CloseApplicationsFilter=Klang.exe,Soundroom.exe
RestartApplications=no
UsePreviousAppDir=yes
UsePreviousTasks=yes
UsePreviousGroup=yes
ShowLanguageDialog=auto

; --- Native Inno Setup 6.7 dark theme ---
WizardStyle=modern dark hidebevels includetitlebar
WizardBackColor=#121212
WizardImageFile=wizard-image.bmp
WizardSmallImageFile=wizard-small.bmp
WizardImageStretch=yes
WizardImageBackColor=#121212
WizardSmallImageBackColor=#121212
WizardSizePercent=115,115

[Languages]
Name: "russian"; MessagesFile: "compiler:Languages\Russian.isl"
Name: "english"; MessagesFile: "compiler:Default.isl"

[CustomMessages]
; --- Russian ---
russian.WelcomeSmartScreen=Примечание SmartScreen: эта сборка не подписана сертификатом, поэтому Windows может показать предупреждение «Система Windows защитила ваш компьютер». Нажмите «Подробнее» -> «Выполнить в любом случае».%n%nВсе пользовательские настройки, плейлисты, горячие клавиши и уровни эмбиента в %APPDATA%\soundroom сохраняются при обновлении.
russian.FinishedSmartScreen=Примечание: если Windows SmartScreen покажет предупреждение при первом запуске, нажмите «Подробнее» -> «Выполнить в любом случае».%n%nЗаписи эмбиента и файл CREDITS.md установлены в resources\ambience.
russian.GroupShortcuts=Ярлыки:
russian.GroupStreaming=Стриминг YouTube (необязательно):
russian.TypeFull=Полная установка (Klang + инструменты стриминга)
russian.TypeCompact=Компактная установка (только Klang, локальные файлы и превью)
russian.TypeCustom=Выборочная установка
russian.CompCore=Klang (основное приложение + 6 записей эмбиента и CREDITS.md)
russian.CompStreamingBundled=Встроенные yt-dlp / ffmpeg (установка в resources\bin)
russian.CompStreamingDownload=Поддержка стриминга YouTube (проверка/загрузка yt-dlp и ffmpeg через winget)
russian.TaskDesktopIcon=Создать ярлык на рабочем столе
russian.TaskStartMenuIcon=Создать ярлык в меню «Пуск»
russian.TaskInstallYtdlp=Проверить и установить недостающие yt-dlp / ffmpeg через winget (не блокирует установку при отсутствии сети)
russian.TaskUpdateYtdlp=Обновить yt-dlp через winget (если потоки перестали работать)
russian.ReadyHeaderMode=Режим установки:
russian.ReadyModeFresh=Чистая установка
russian.ReadyModeUpgrade=Обновление поверх существующей версии (пользовательские данные сохранятся)
russian.ReadyModeLegacyUpgrade=Обновление поверх Soundroom NSIS (пользовательские данные в %APPDATA%\soundroom сохранятся)
russian.ReadyHeaderTools=Инструменты стриминга:
russian.ReadyHeaderAssets=Ресурсы:
russian.ReadyAssetsValue=Аудиозаписи эмбиента (6 .ogg) + CREDITS.md -> resources\ambience
russian.ReadyBundledBin=Встроенные бинарники в установщике:
russian.ReadyHeaderSmartScreen=Безопасность (SmartScreen):
russian.ReadySmartScreenValue=Неподписанная сборка: при запуске Windows может запросить подтверждение («Подробнее» -> «Выполнить в любом случае»).
russian.ToolFound=найден
russian.ToolBundled=встроен (будет установлен в resources\bin)
russian.ToolMissing=не найден
russian.LogTitle=Журнал установки:
russian.LogStarting=Инициализация установки Klang {#AppVersion}...
russian.LogUpgradeDetected=Обнаружена существующая установка - конфиг в %APPDATA%\soundroom не будет затронут.
russian.LogLegacyDetected=Обнаружена старая NSIS-установка Soundroom. Пользовательские данные сохраняются.
russian.LogConfigFound=Найдены пользовательские данные в %APPDATA%\soundroom (%1) - перезапись отключена.
russian.LogFilesDone=Файлы приложения, ambience/*.ogg и CREDITS.md установлены.
russian.LogBundledToolsDone=Встроенные yt-dlp/ffmpeg скопированы в {app}\resources\bin.
russian.LogShortcutsDone=Ярлыки созданы.
russian.LogCheckingTools=Проверка yt-dlp и ffmpeg...
russian.LogInstallingYtdlp=Запуск winget для установки/обновления yt-dlp...
russian.LogInstallingFfmpeg=Запуск winget для установки yt-dlp.FFmpeg...
russian.LogWingetMissing=winget не найден. Установите позже: winget install --id yt-dlp.yt-dlp
russian.LogToolInstallOk=Команда winget завершена успешно (код 0).
russian.LogToolInstallWarn=winget завершился с кодом %1. Основное приложение установлено корректно; yt-dlp/ffmpeg можно установить позже.
russian.LogDone=Установка завершена.
russian.StatusWingetYtdlp=Проверка/установка yt-dlp через winget...
russian.StatusWingetFfmpeg=Установка ffmpeg через winget...
russian.UninstallDataPrompt=Удалить также пользовательские данные Klang/Soundroom (%APPDATA%\soundroom)?%n%nВключает плейлисты, библиотеку, горячие клавиши, уровни эмбиента, пользовательские звуки и локальную папку bin.%n%nНажмите «Нет», чтобы сохранить данные для будущей установки.
russian.LaunchProgram=Запустить %1

; --- English ---
english.WelcomeSmartScreen=SmartScreen note: this build is unsigned, so Windows may show "Windows protected your PC". Click "More info" -> "Run anyway".%n%nAll user settings, playlists, shortcuts, and ambience levels in %APPDATA%\soundroom are preserved across upgrades.
english.FinishedSmartScreen=Note: if Windows SmartScreen warns on first launch, click "More info" -> "Run anyway".%n%nBundled ambience recordings and CREDITS.md were installed to resources\ambience.
english.GroupShortcuts=Shortcuts:
english.GroupStreaming=YouTube streaming (optional):
english.TypeFull=Full installation (Klang + streaming tools)
english.TypeCompact=Compact installation (Klang, local files & previews only)
english.TypeCustom=Custom installation
english.CompCore=Klang (core application + 6 ambience recordings & CREDITS.md)
english.CompStreamingBundled=Bundled yt-dlp / ffmpeg (install to resources\bin)
english.CompStreamingDownload=YouTube streaming support (check/download yt-dlp & ffmpeg via winget)
english.TaskDesktopIcon=Create a Desktop shortcut
english.TaskStartMenuIcon=Create a Start Menu shortcut
english.TaskInstallYtdlp=Check and install missing yt-dlp / ffmpeg via winget (non-blocking if offline)
english.TaskUpdateYtdlp=Update yt-dlp via winget (if streams stop working)
english.ReadyHeaderMode=Install mode:
english.ReadyModeFresh=Fresh install
english.ReadyModeUpgrade=Upgrade existing installation (user data will be preserved)
english.ReadyModeLegacyUpgrade=Upgrade over legacy Soundroom NSIS install (%APPDATA%\soundroom preserved)
english.ReadyHeaderTools=Streaming tools:
english.ReadyHeaderAssets=Bundled resources:
english.ReadyAssetsValue=Ambience recordings (6 .ogg) + CREDITS.md -> resources\ambience
english.ReadyBundledBin=Bundled binaries in installer:
english.ReadyHeaderSmartScreen=Security (SmartScreen):
english.ReadySmartScreenValue=Unsigned build: Windows may prompt "More info" -> "Run anyway" on launch.
english.ToolFound=found
english.ToolBundled=bundled (will install to resources\bin)
english.ToolMissing=missing
english.LogTitle=Install log:
english.LogStarting=Starting Klang {#AppVersion} installation...
english.LogUpgradeDetected=Existing installation detected - %APPDATA%\soundroom config will be preserved.
english.LogLegacyDetected=Legacy Soundroom NSIS install detected. User data will be preserved.
english.LogConfigFound=Existing user data found in %APPDATA%\soundroom (%1) - will NOT be overwritten.
english.LogFilesDone=Application files, ambience/*.ogg, and CREDITS.md installed.
english.LogBundledToolsDone=Bundled yt-dlp/ffmpeg copied to {app}\resources\bin.
english.LogShortcutsDone=Shortcuts created.
english.LogCheckingTools=Checking yt-dlp and ffmpeg...
english.LogInstallingYtdlp=Running winget to install/update yt-dlp...
english.LogInstallingFfmpeg=Running winget to install yt-dlp.FFmpeg...
english.LogWingetMissing=winget not found. Install later: winget install --id yt-dlp.yt-dlp
english.LogToolInstallOk=winget finished successfully (exit code 0).
english.LogToolInstallWarn=winget exited with code %1. The app is installed and works; you can install yt-dlp/ffmpeg later.
english.LogDone=Installation completed.
english.StatusWingetYtdlp=Checking/installing yt-dlp via winget...
english.StatusWingetFfmpeg=Installing ffmpeg via winget...
english.UninstallDataPrompt=Also delete Klang/Soundroom user data (%APPDATA%\soundroom)?%n%nThis includes playlists, library, shortcuts, ambience levels, custom ambience files, and the local bin folder.%n%nChoose "No" to keep your data for future installs.
english.LaunchProgram=Launch %1

[Types]
Name: "full"; Description: "{cm:TypeFull}"
Name: "compact"; Description: "{cm:TypeCompact}"
Name: "custom"; Description: "{cm:TypeCustom}"; Flags: iscustom

[Components]
Name: "core"; Description: "{cm:CompCore}"; Types: full compact custom; Flags: fixed
#if HaveYtdlp || HaveFfmpeg
Name: "streaming"; Description: "{cm:CompStreamingBundled}"; Types: full custom
#else
Name: "streaming"; Description: "{cm:CompStreamingDownload}"; Types: full custom
#endif

[Tasks]
Name: "desktopicon"; Description: "{cm:TaskDesktopIcon}"; GroupDescription: "{cm:GroupShortcuts}"; Flags: checkedonce
Name: "startmenuicon"; Description: "{cm:TaskStartMenuIcon}"; GroupDescription: "{cm:GroupShortcuts}"; Flags: checkedonce
Name: "installytdlp"; Description: "{cm:TaskInstallYtdlp}"; GroupDescription: "{cm:GroupStreaming}"; Flags: checkedonce; Check: ShouldOfferStreamingDownload
Name: "updateytdlp"; Description: "{cm:TaskUpdateYtdlp}"; GroupDescription: "{cm:GroupStreaming}"; Flags: unchecked; Check: HasAllStreamingTools

[InstallDelete]
; Clean up legacy Soundroom.exe when upgrading in-place inside an existing Soundroom folder
Type: files; Name: "{app}\Soundroom.exe"

[Files]
; Includes Klang.exe, resources\app.asar, resources\ambience\*.ogg, and resources\ambience\CREDITS.md
; Excludes resources\bin\* so optional yt-dlp.exe/ffmpeg.exe are controlled solely by the "streaming" component.
Source: "{#SourceDir}\*"; DestDir: "{app}"; Excludes: "resources\bin\*"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "klang.ico"; DestDir: "{app}"; Flags: ignoreversion
; Optional bundled streaming binaries placed in {app}\resources\bin (exact path checked by src/main/resolver.ts)
#if HaveYtdlp
Source: "{#BundledBinDir}\yt-dlp.exe"; DestDir: "{app}\resources\bin"; Components: streaming; Flags: ignoreversion
#endif
#if HaveFfmpeg
Source: "{#BundledBinDir}\ffmpeg.exe"; DestDir: "{app}\resources\bin"; Components: streaming; Flags: ignoreversion
#endif

[Icons]
Name: "{autoprograms}\{#AppName}"; Filename: "{app}\{#AppExeName}"; IconFilename: "{app}\klang.ico"; Comment: "{#AppName} (formerly {#LegacyAppName})"; Tasks: startmenuicon
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\{#AppExeName}"; IconFilename: "{app}\klang.ico"; Comment: "{#AppName} (formerly {#LegacyAppName})"; Tasks: desktopicon
Name: "{autoprograms}\Uninstall {#AppName}"; Filename: "{uninstallexe}"; Tasks: startmenuicon

[Run]
Filename: "{app}\{#AppExeName}"; Description: "{cm:LaunchProgram,{#AppName}}"; Flags: nowait postinstall skipifsilent

[Code]
var
  LogMemo: TNewMemo;
  LogTitleLabel: TNewStaticText;
  HasPrevInno: Boolean;
  HasPrevNsis: Boolean;

function UserDataDir: String;
begin
  Result := ExpandConstant('{userappdata}\{#UserDataFolder}');
end;

function FindToolPath(const ExeName: String): String;
var
  Candidate: String;
begin
  Result := '';

  // 1. %APPDATA%\soundroom\bin (matches src/main/resolver.ts)
  Candidate := AddBackslash(UserDataDir) + 'bin\' + ExeName;
  if FileExists(Candidate) then
  begin
    Result := Candidate;
    Exit;
  end;

  // 2. {app}\resources\bin (matches src/main/resolver.ts)
  Candidate := ExpandConstant('{app}\resources\bin\') + ExeName;
  if FileExists(Candidate) then
  begin
    Result := Candidate;
    Exit;
  end;

  // 3. WinGet Links alias folder
  Candidate := ExpandConstant('{localappdata}\Microsoft\WinGet\Links\') + ExeName;
  if FileExists(Candidate) then
  begin
    Result := Candidate;
    Exit;
  end;

  // 4. PATH
  Result := FileSearch(ExeName, GetEnv('PATH'));
end;

function HasYtDlp: Boolean;
begin
  Result := FindToolPath('yt-dlp.exe') <> '';
end;

function HasFfmpeg: Boolean;
begin
  Result := FindToolPath('ffmpeg.exe') <> '';
end;

function HasBundledYtdlpDef: Boolean;
begin
#if HaveYtdlp
  Result := True;
#else
  Result := False;
#endif
end;

function HasBundledFfmpegDef: Boolean;
begin
#if HaveFfmpeg
  Result := True;
#else
  Result := False;
#endif
end;

function NeedsStreamingTools: Boolean;
var
  WillHaveYt, WillHaveFf: Boolean;
begin
  WillHaveYt := HasYtDlp or (WizardIsComponentSelected('streaming') and HasBundledYtdlpDef);
  WillHaveFf := HasFfmpeg or (WizardIsComponentSelected('streaming') and HasBundledFfmpegDef);
  Result := (not WillHaveYt) or (not WillHaveFf);
end;

function ShouldOfferStreamingDownload: Boolean;
begin
  Result := WizardIsComponentSelected('streaming') and NeedsStreamingTools;
end;

function HasAllStreamingTools: Boolean;
begin
  Result := HasYtDlp and HasFfmpeg;
end;

function PreservedUserItems: String;
var
  Items: String;
  Base: String;
begin
  Items := '';
  Base := AddBackslash(UserDataDir);
  if FileExists(Base + 'config.json') then Items := Items + 'config.json, ';
  if FileExists(Base + 'files.json') then Items := Items + 'files.json, ';
  if FileExists(Base + 'keys.json') then Items := Items + 'keys.json, ';
  if DirExists(Base + 'Local Storage') then Items := Items + 'Local Storage, ';
  if DirExists(Base + 'ambience') then Items := Items + 'ambience, ';
  if DirExists(Base + 'Cache') then Items := Items + 'Cache, ';
  if Length(Items) > 2 then
    Delete(Items, Length(Items) - 1, 2);
  Result := Items;
end;

function FindWinget: String;
var
  Candidate: String;
begin
  Result := FileSearch('winget.exe', GetEnv('PATH'));
  if Result = '' then
  begin
    Candidate := ExpandConstant('{localappdata}\Microsoft\WindowsApps\winget.exe');
    if FileExists(Candidate) then
      Result := Candidate;
  end;
end;

procedure DetectPreviousInstalls;
var
  Dummy: String;
begin
  HasPrevInno :=
    RegQueryStringValue(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{8E4F2C1A-6B7D-4A9E-9F12-3C5D7E8A1B20}_is1', 'UninstallString', Dummy) or
    RegQueryStringValue(HKLM, 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{8E4F2C1A-6B7D-4A9E-9F12-3C5D7E8A1B20}_is1', 'UninstallString', Dummy);

  HasPrevNsis :=
    FileExists(ExpandConstant('{localappdata}\Programs\Soundroom\Uninstall Soundroom.exe')) or
    FileExists(ExpandConstant('{autopf}\Soundroom\Uninstall Soundroom.exe'));
end;

procedure AppendLog(const Line: String);
begin
  if Assigned(LogMemo) then
  begin
    LogMemo.Lines.Add('[' + GetDateTimeString('hh:nn:ss', ':', '-') + '] ' + Line);
    LogMemo.SelStart := Length(LogMemo.Text);
    LogMemo.SelLength := 0;
    LogMemo.Update;
  end;
end;

function ToolStatusText(Found: Boolean; const PathStr: String): String;
begin
  if Found then
    Result := CustomMessage('ToolFound') + ' (' + PathStr + ')'
  else
    Result := CustomMessage('ToolMissing');
end;

procedure InitializeWizard;
var
  TopPos: Integer;
begin
  DetectPreviousInstalls;

  // Append SmartScreen & config preservation note cleanly to Welcome and Finished pages
  WizardForm.WelcomeLabel2.Caption :=
    WizardForm.WelcomeLabel2.Caption + #13#10#13#10 +
    ExpandConstant('{cm:WelcomeSmartScreen}');

  WizardForm.FinishedLabel.Caption :=
    WizardForm.FinishedLabel.Caption + #13#10#13#10 +
    ExpandConstant('{cm:FinishedSmartScreen}');

  // Live install log panel on the Installing page
  TopPos := WizardForm.ProgressGauge.Top + WizardForm.ProgressGauge.Height + ScaleY(14);

  LogTitleLabel := TNewStaticText.Create(WizardForm.InstallingPage);
  LogTitleLabel.Parent := WizardForm.InstallingPage;
  LogTitleLabel.Left := WizardForm.ProgressGauge.Left;
  LogTitleLabel.Top := TopPos;
  LogTitleLabel.Caption := CustomMessage('LogTitle');
  LogTitleLabel.Font.Style := [fsBold];

  LogMemo := TNewMemo.Create(WizardForm.InstallingPage);
  LogMemo.Parent := WizardForm.InstallingPage;
  LogMemo.Left := WizardForm.ProgressGauge.Left;
  LogMemo.Top := LogTitleLabel.Top + LogTitleLabel.Height + ScaleY(4);
  LogMemo.Width := WizardForm.ProgressGauge.Width;
  LogMemo.Height := WizardForm.InstallingPage.ClientHeight - LogMemo.Top - ScaleY(8);
  LogMemo.ReadOnly := True;
  LogMemo.ScrollBars := ssVertical;
  LogMemo.WordWrap := True;
  LogMemo.Color := $181818;
  LogMemo.Font.Name := 'Consolas';
  LogMemo.Font.Size := 8;
  LogMemo.Font.Color := $E5E5E5;
  LogMemo.Anchors := [akLeft, akTop, akRight, akBottom];
end;

function UpdateReadyMemo(Space, NewLine, MemoUserInfoInfo, MemoDirInfo, MemoTypeInfo,
  MemoComponentsInfo, MemoGroupInfo, MemoTasksInfo: String): String;
var
  S, YtPath, FfPath: String;
begin
  S := '';
  if MemoDirInfo <> '' then S := S + MemoDirInfo + NewLine + NewLine;
  if MemoComponentsInfo <> '' then S := S + MemoComponentsInfo + NewLine + NewLine;
  if MemoGroupInfo <> '' then S := S + MemoGroupInfo + NewLine + NewLine;

  S := S + CustomMessage('ReadyHeaderMode') + NewLine + Space;
  if HasPrevInno then
    S := S + CustomMessage('ReadyModeUpgrade')
  else if HasPrevNsis then
    S := S + CustomMessage('ReadyModeLegacyUpgrade')
  else
    S := S + CustomMessage('ReadyModeFresh');
  S := S + NewLine + NewLine;

  S := S + CustomMessage('ReadyHeaderAssets') + NewLine + Space + CustomMessage('ReadyAssetsValue') + NewLine + NewLine;

  YtPath := FindToolPath('yt-dlp.exe');
  FfPath := FindToolPath('ffmpeg.exe');
  S := S + CustomMessage('ReadyHeaderTools') + NewLine;
  if HasBundledYtdlpDef and WizardIsComponentSelected('streaming') then
    S := S + Space + 'yt-dlp: ' + CustomMessage('ToolBundled') + NewLine
  else
    S := S + Space + 'yt-dlp: ' + ToolStatusText(YtPath <> '', YtPath) + NewLine;
  if HasBundledFfmpegDef and WizardIsComponentSelected('streaming') then
    S := S + Space + 'ffmpeg: ' + CustomMessage('ToolBundled') + NewLine + NewLine
  else
    S := S + Space + 'ffmpeg: ' + ToolStatusText(FfPath <> '', FfPath) + NewLine + NewLine;

  if MemoTasksInfo <> '' then S := S + MemoTasksInfo + NewLine + NewLine;

  S := S + CustomMessage('ReadyHeaderSmartScreen') + NewLine + Space + CustomMessage('ReadySmartScreenValue');
  Result := S;
end;

procedure RunWingetTask(const Args, StatusMsg, StartLogMsg: String);
var
  WingetExe: String;
  ResultCode: Integer;
begin
  WingetExe := FindWinget;
  if WingetExe = '' then
  begin
    AppendLog(CustomMessage('LogWingetMissing'));
    Exit;
  end;

  WizardForm.StatusLabel.Caption := StatusMsg;
  WizardForm.StatusLabel.Update;
  AppendLog(StartLogMsg);

  if Exec(WingetExe, Args, '', SW_HIDE, ewWaitUntilTerminated, ResultCode) then
  begin
    if ResultCode = 0 then
      AppendLog(CustomMessage('LogToolInstallOk'))
    else
      AppendLog(FmtMessage(CustomMessage('LogToolInstallWarn'), [IntToStr(ResultCode)]));
  end
  else
  begin
    AppendLog(FmtMessage(CustomMessage('LogToolInstallWarn'), [IntToStr(ResultCode)]));
  end;
end;

procedure CurStepChanged(CurStep: TSetupStep);
var
  YtPath, FfPath, Kept: String;
begin
  if CurStep = ssInstall then
  begin
    LogMemo.Lines.Clear;
    AppendLog(CustomMessage('LogStarting'));

    if HasPrevInno then
      AppendLog(CustomMessage('LogUpgradeDetected'))
    else if HasPrevNsis then
      AppendLog(CustomMessage('LogLegacyDetected'));

    Kept := PreservedUserItems;
    if Kept <> '' then
      AppendLog(FmtMessage(CustomMessage('LogConfigFound'), [Kept]));

    AppendLog(CustomMessage('LogCheckingTools'));
    YtPath := FindToolPath('yt-dlp.exe');
    FfPath := FindToolPath('ffmpeg.exe');
    AppendLog('yt-dlp: ' + ToolStatusText(YtPath <> '', YtPath));
    AppendLog('ffmpeg: ' + ToolStatusText(FfPath <> '', FfPath));
  end
  else if CurStep = ssPostInstall then
  begin
    AppendLog(CustomMessage('LogFilesDone'));
    if (HasBundledYtdlpDef or HasBundledFfmpegDef) and WizardIsComponentSelected('streaming') then
      AppendLog(CustomMessage('LogBundledToolsDone'));
    if WizardIsTaskSelected('desktopicon') or WizardIsTaskSelected('startmenuicon') then
      AppendLog(CustomMessage('LogShortcutsDone'));

    if WizardIsComponentSelected('streaming') and WizardIsTaskSelected('installytdlp') then
    begin
      if not HasYtDlp then
        RunWingetTask(
          'install --id yt-dlp.yt-dlp --exact --silent --accept-package-agreements --accept-source-agreements',
          CustomMessage('StatusWingetYtdlp'),
          CustomMessage('LogInstallingYtdlp')
        );
      if not HasFfmpeg then
        RunWingetTask(
          'install --id yt-dlp.FFmpeg --exact --silent --accept-package-agreements --accept-source-agreements',
          CustomMessage('StatusWingetFfmpeg'),
          CustomMessage('LogInstallingFfmpeg')
        );
      AppendLog('yt-dlp: ' + ToolStatusText(HasYtDlp, FindToolPath('yt-dlp.exe')));
      AppendLog('ffmpeg: ' + ToolStatusText(HasFfmpeg, FindToolPath('ffmpeg.exe')));
    end
    else if WizardIsTaskSelected('updateytdlp') then
    begin
      RunWingetTask(
        'upgrade --id yt-dlp.yt-dlp --exact --silent --accept-package-agreements --accept-source-agreements',
        CustomMessage('StatusWingetYtdlp'),
        CustomMessage('LogInstallingYtdlp')
      );
    end;

    AppendLog(CustomMessage('LogDone'));
  end;
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if (CurUninstallStep = usPostUninstall) and (not UninstallSilent) then
  begin
    if DirExists(UserDataDir) then
    begin
      if MsgBox(CustomMessage('UninstallDataPrompt'), mbConfirmation, MB_YESNO or MB_DEFBUTTON2) = IDYES then
        DelTree(UserDataDir, True, True, True);
    end;
  end;
end;
