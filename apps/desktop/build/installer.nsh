; Runs on a real uninstall, not when an update replaces the program: leave nothing of ours behind.
; What stays is Windows' own history (its app backup and Start menu cloud data), which is not ours to edit.
!define EXPLORER "Software\Microsoft\Windows\CurrentVersion\Explorer"
!define WINDOWS "Software\Microsoft\Windows\CurrentVersion"
!define ME "app.minelens.desktop"

!macro customUnInstall
  ${ifNot} ${isUpdated}
    RMDir /r "$LOCALAPPDATA\minelens-desktop-updater"

    ; Start with the computer
    DeleteRegValue HKCU "${WINDOWS}\Run" "${ME}"
    DeleteRegValue HKCU "${WINDOWS}\RunNotification" "StartupTNoti${ME}"
    DeleteRegValue HKCU "${EXPLORER}\StartupApproved\Run" "${ME}"

    ; Notifications
    DeleteRegKey HKCU "${WINDOWS}\Notifications\Settings\${ME}"
    DeleteRegKey HKCU "${WINDOWS}\PushNotifications\Backup\${ME}"
    DeleteRegKey HKCU "Software\Classes\AppUserModelId\${ME}"

    ; What Explorer remembers of the program
    DeleteRegKey HKCU "${WINDOWS}\Start\TileProperties\W~${ME}"
    DeleteRegValue HKCU "${EXPLORER}\FeatureUsage\AppSwitched" "${ME}"
    DeleteRegValue HKCU "${EXPLORER}\FeatureUsage\ShowJumpView" "${ME}"
    DeleteRegValue HKCU "${EXPLORER}\FeatureUsage\AppBadgeUpdated" "${ME}"
    DeleteRegValue HKCU "${EXPLORER}\FeatureUsage\AppLaunch" "${ME}"
    DeleteRegValue HKCU "Software\Classes\Local Settings\Software\Microsoft\Windows\Shell\MuiCache" "$INSTDIR\MineLens.exe.FriendlyAppName"
    DeleteRegValue HKCU "Software\Classes\Local Settings\Software\Microsoft\Windows\Shell\MuiCache" "$INSTDIR\MineLens.exe.ApplicationCompany"

    ; Electron registers a class, under an id of its own, so that clicking a notification opens the app.
    StrCpy $R0 0
    minelens_next:
      EnumRegKey $R1 HKCU "Software\Classes\CLSID" $R0
      StrCmp $R1 "" minelens_done
      ReadRegStr $R2 HKCU "Software\Classes\CLSID\$R1\LocalServer32" ""
      StrCmp $R2 "$INSTDIR\MineLens.exe" 0 minelens_skip
        DeleteRegKey HKCU "Software\Classes\CLSID\$R1"
        Goto minelens_next
      minelens_skip:
      IntOp $R0 $R0 + 1
      Goto minelens_next
    minelens_done:

    ; Windows lets go of the files of a program that has just been closed when it feels like it: insist.
    SetOutPath $TEMP
    StrCpy $R0 0
    minelens_remove:
      RMDir /r "$INSTDIR"
      IfFileExists "$INSTDIR\*.*" 0 minelens_removed
      IntOp $R0 $R0 + 1
      IntCmp $R0 20 minelens_removed 0 minelens_removed
      !insertmacro KILL_PROCESS "${APP_EXECUTABLE_FILENAME}" 1
      Sleep 500
      Goto minelens_remove
    minelens_removed:
  ${endIf}
!macroend
