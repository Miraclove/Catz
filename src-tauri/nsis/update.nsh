; Catz 0.4.0 and 0.4.1 opened verified installers from the cache without flags.
!define MUI_CUSTOMFUNCTION_GUIINIT CatzInitCachedUpgrade
Var CatzRestartAfterInstall

; Tauri includes this file before its installer variables are declared.
!macro NSIS_HOOK_PREFINISHPAGE
  Function CatzInitCachedUpgrade
    ${If} $UpdateMode = 1
    ${OrIf} $PassiveMode = 1
    ${OrIf} $CmdLineInstallDir != ""
    ${OrIf} $EXEDIR != "$LOCALAPPDATA\${BUNDLEID}\updates"
      Return
    ${EndIf}

    Push $0
    Push $1
    ReadRegStr $0 SHCTX "${UNINSTKEY}" "DisplayVersion"
    ReadRegStr $1 SHCTX "${UNINSTKEY}" "UninstallString"
    ${If} $0 != ""
    ${AndIf} $1 == "$\"$INSTDIR\uninstall.exe$\""
    ${AndIf} ${FileExists} "$INSTDIR\${MAINBINARYNAME}.exe"
    ${AndIf} ${FileExists} "$INSTDIR\uninstall.exe"
      nsis_tauri_utils::SemverCompare "${VERSION}" $0
      Pop $1
      ${If} $1 = 1
        StrCpy $PassiveMode 1
        StrCpy $UpdateMode 1
        StrCpy $CatzRestartAfterInstall 1
      ${EndIf}
    ${EndIf}
    Pop $1
    Pop $0
  FunctionEnd

  Function CatzWaitForLaunchingProcess
    Push $0
    Push $1
    ${GetOptions} $CMDLINE "/WAITPID=" $0
    ${IfNot} ${Errors}
    ${AndIf} $0 > 0
      StrCpy $CatzRestartAfterInstall 1
      ; SYNCHRONIZE gives the installer a handle it can wait on, even during exit.
      System::Call 'kernel32::OpenProcess(i 0x00100000, i 0, i r0) p .r1'
      ${If} $1 <> 0
        System::Call 'kernel32::WaitForSingleObject(p r1, i 15000)'
        System::Call 'kernel32::CloseHandle(p r1)'
      ${EndIf}
    ${EndIf}
    Pop $1
    Pop $0
  FunctionEnd

  Function CatzWaitForWritableFile
    Exch $0
    Push $1
    Push $2
    ${If} ${FileExists} "$0"
      StrCpy $1 0
      ${Do}
        ; Open the existing file for writing without truncating it.
        System::Call 'kernel32::CreateFileW(w r0, i 0x40000000, i 0, p 0, i 3, i 0x80, p 0) p .r2'
        ${If} $2 <> -1
          System::Call 'kernel32::CloseHandle(p r2)'
          ${ExitDo}
        ${EndIf}
        Sleep 100
        IntOp $1 $1 + 1
      ${LoopWhile} $1 < 100
      ${If} $2 = -1
        Abort $FailedToKillAppMessage
      ${EndIf}
    ${EndIf}
    Pop $2
    Pop $1
    Pop $0
  FunctionEnd
!macroend

!macro NSIS_HOOK_PREINSTALL
  ${If} $UpdateMode = 1
    Call CatzWaitForLaunchingProcess
    ; Legacy updaters leave Catz running. Close it before checking for locks.
    !insertmacro CheckIfAppIsRunning "$INSTDIR\${MAINBINARYNAME}.exe" "${PRODUCTNAME}"
    Push "$INSTDIR\${MAINBINARYNAME}.exe"
    Call CatzWaitForWritableFile
    Push "$INSTDIR\WebView2Loader.dll"
    Call CatzWaitForWritableFile
    Push "$INSTDIR\uninstall.exe"
    Call CatzWaitForWritableFile
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ${If} $CatzRestartAfterInstall = 1
    ; In-app upgrades already run in the installed user's context.
    Exec '"$INSTDIR\${MAINBINARYNAME}.exe"'
  ${EndIf}
!macroend
