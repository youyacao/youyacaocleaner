; 优雅草清理器辅助安装脚本：欢迎页、快捷方式选项、任务栏固定
; 不使用 PowerShell / 第三方固定工具，降低误报。

!include LogicLib.nsh
!include nsDialogs.nsh

Var yycDlg
Var yycChkDesktop
Var yycChkTaskbar
Var yycOptDesktop
Var yycOptTaskbar

!macro customWelcomePage
  !insertmacro MUI_PAGE_WELCOME
!macroend

!macro customInit
  StrCpy $yycOptDesktop ${BST_CHECKED}
  StrCpy $yycOptTaskbar ${BST_CHECKED}
!macroend

!macro customPageAfterChangeDir
  Page custom yycOptionsPage yycOptionsLeave
!macroend

!macro customFinishPage
  !ifndef HIDE_RUN_AFTER_FINISH
    Function StartApp
      ${if} ${isUpdated}
        StrCpy $1 "--updated"
      ${else}
        StrCpy $1 ""
      ${endif}
      ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "$1"
    FunctionEnd

    !define MUI_FINISHPAGE_RUN
    !define MUI_FINISHPAGE_RUN_TEXT "立即运行优雅草清理器"
    !define MUI_FINISHPAGE_RUN_FUNCTION "StartApp"
  !endif
  !insertmacro MUI_PAGE_FINISH
!macroend

Function yycOptionsPage
  nsDialogs::Create 1018
  Pop $yycDlg
  ${If} $yycDlg == error
    Abort
  ${EndIf}

  ${NSD_CreateLabel} 0 0 100% 28u "请选择需要创建的快捷方式。以下选项默认勾选，可取消后再继续安装。"
  Pop $0

  ${NSD_CreateCheckbox} 0 36u 100% 14u "创建桌面图标"
  Pop $yycChkDesktop
  ${NSD_SetState} $yycChkDesktop $yycOptDesktop

  ${NSD_CreateCheckbox} 0 56u 100% 14u "加入任务栏"
  Pop $yycChkTaskbar
  ${NSD_SetState} $yycChkTaskbar $yycOptTaskbar

  ${NSD_CreateLabel} 0 82u 100% 36u "说明：Windows 10/11 可能限制程序自动固定任务栏。若安装后任务栏未出现图标，可从开始菜单或桌面图标手动固定。"
  Pop $0

  nsDialogs::Show
FunctionEnd

Function yycOptionsLeave
  ${NSD_GetState} $yycChkDesktop $yycOptDesktop
  ${NSD_GetState} $yycChkTaskbar $yycOptTaskbar
FunctionEnd

!macro customInstall
  ${If} $yycOptDesktop != ${BST_CHECKED}
    Delete "$newDesktopLink"
    WinShell::UninstShortcut "$newDesktopLink"
  ${EndIf}

  ${If} $yycOptTaskbar == ${BST_CHECKED}
    SetShellVarContext current
    CreateDirectory "$APPDATA\Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar"
    CreateShortCut "$APPDATA\Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar\${SHORTCUT_NAME}.lnk" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" 0
    System::Call 'Shell32::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)'
    ${If} $installMode == "all"
      SetShellVarContext all
    ${EndIf}
  ${EndIf}
!macroend

!macro customUnInstall
  SetShellVarContext current
  Delete "$APPDATA\Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar\${SHORTCUT_NAME}.lnk"
  Delete "$DESKTOP\${SHORTCUT_NAME}.lnk"
  ${If} $installMode == "all"
    SetShellVarContext all
  ${EndIf}
!macroend
