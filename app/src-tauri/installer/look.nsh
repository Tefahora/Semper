; The installer in the colours of Semper: One Dark, as in palettes.ts. Tauri puts this before its own pages.
; Only the look is here. Should a part of it fail, that part has the look of Windows.

!define MUI_BGCOLOR "282C33"
!define MUI_TEXTCOLOR "DCE0E5"
!define MUI_HEADERIMAGE_RIGHT
; Polish and Korean need the room.
!define MUI_FINISHPAGE_TEXT_LARGE
!define MUI_CUSTOMFUNCTION_GUIINIT Look
!define MUI_CUSTOMFUNCTION_UNGUIINIT un.Look

!macro PAINT UN
  ; Puts a picture again at the exact size of its place. Windows only drops lines of it, and its edges look torn.
  Function ${UN}Smooth
    Exch $0
    Push $1
    Push $2
    Push $3
    Push $4
    Push $5
    Push $6
    Push $7
    Push $8
    Push $9
    StrCpy $1 "$PLUGINSDIR\modern-wizard.bmp"
    System::Call 'user32::GetDlgCtrlID(p $0) i .r2'
    ${If} $2 = 1046
      StrCpy $1 "$PLUGINSDIR\modern-header.bmp"
      StrCpy $6 0xFF282C33
    ${Else}
      StrCpy $6 0xFF2F343E
    ${EndIf}
    System::Call '*(i, i, i, i) p .r2'
    System::Call 'user32::GetClientRect(p $0, p r2)'
    System::Call '*$2(i, i, i .r3, i .r4)'
    System::Call 'user32::GetDlgCtrlID(p r0) i .r5'
    ${If} $5 = 1046
    ${AndIf} $3 > $4
      ; Only as wide as the logo: the text beside it may need the rest.
      System::Call 'user32::MapWindowPoints(p r0, p $HWNDPARENT, p r2, i 1)'
      System::Call '*$2(i .r5, i .r7)'
      IntOp $5 $5 + $3
      IntOp $5 $5 - $4
      StrCpy $3 $4
      System::Call 'user32::SetWindowPos(p r0, p 0, i r5, i r7, i r3, i r4, i 0x14)'
    ${EndIf}
    System::Free $2
    System::Call '*(i 1, p 0, i 0, i 0) p .r2'
    System::Call 'gdiplus::GdiplusStartup(*p .r9, p r2, p 0)'
    System::Free $2
    System::Call 'gdiplus::GdipCreateBitmapFromFile(w r1, *p .r5) i .r2'
    ${If} $2 = 0
      StrCpy $1 $6
      System::Call 'gdiplus::GdipCreateBitmapFromScan0(i r3, i r4, i 0, i 0x22009, p 0, *p .r6)'
      System::Call 'gdiplus::GdipGetImageGraphicsContext(p r6, *p .r2)'
      System::Call 'gdiplus::GdipGraphicsClear(p r2, i r1)'
      System::Call 'gdiplus::GdipSetInterpolationMode(p r2, i 7)'
      System::Call 'gdiplus::GdipSetPixelOffsetMode(p r2, i 2)'
      ; Never out of shape: the place has not the same one in all languages.
      System::Call 'gdiplus::GdipGetImageWidth(p r5, *i .r7)'
      System::Call 'gdiplus::GdipGetImageHeight(p r5, *i .r8)'
      IntOp $7 $7 * $4
      IntOp $7 $7 / $8
      IntOp $8 $3 - $7
      IntOp $8 $8 / 2
      System::Call 'gdiplus::GdipDrawImageRectI(p r2, p r5, i r8, i 0, i r7, i r4)'
      System::Call 'gdiplus::GdipDeleteGraphics(p r2)'
      System::Call 'gdiplus::GdipCreateHBITMAPFromBitmap(p r6, *p .r2, i 0) i .r1'
      ${If} $1 = 0
        SendMessage $0 0x172 0 $2
      ${EndIf}
      System::Call 'gdiplus::GdipDisposeImage(p r6)'
      System::Call 'gdiplus::GdipDisposeImage(p r5)'
    ${EndIf}
    System::Call 'gdiplus::GdiplusShutdown(p r9)'
    Pop $9
    Pop $8
    Pop $7
    Pop $6
    Pop $5
    Pop $4
    Pop $3
    Pop $2
    Pop $1
    Pop $0
  FunctionEnd

  ; The font of Windows 11 in place of the one of Windows 95, a little larger, and as bold.
  Function ${UN}Font
    Exch $0
    Push $1
    Push $2
    Push $3
    Push $4
    SendMessage $0 0x31 0 0 $1
    System::Alloc 92
    Pop $2
    System::Call 'gdi32::GetObjectW(p r1, i 92, p r2)'
    System::Call '*$2(i .r3, i, i, i, i .r1)'
    System::Free $2
    IntOp $3 $3 * 12
    IntOp $3 $3 / 11
    System::Call 'gdi32::CreateFontW(i r3, i 0, i 0, i 0, i r1, i 0, i 0, i 0, i 1, i 0, i 0, i 5, i 0, w "Segoe UI") p .r1'
    SendMessage $0 0x30 $1 1
    ; Its lines are higher. Those next to the logo also have room that they do not use.
    System::Call 'user32::GetClassNameW(p r0, w .r1, i 64)'
    ${If} $1 == "Static"
      System::Call '*(i, i, i, i) p .r2'
      System::Call 'user32::GetClientRect(p r0, p r2)'
      System::Call '*$2(i, i, i .r1, i .r4)'
      System::Free $2
      IntOp $3 $3 / -4
      IntOp $4 $4 + $3
      System::Call 'user32::GetDlgCtrlID(p r0) i .r2'
      ${If} $2 = 1037
      ${OrIf} $2 = 1038
        IntOp $1 $1 * 3
        IntOp $1 $1 / 2
      ${EndIf}
      System::Call 'user32::SetWindowPos(p r0, p 0, i 0, i 0, i r1, i r4, i 0x16)'
    ${EndIf}
    System::Call 'user32::GetDlgCtrlID(p r0) i .r2'
    ${If} $2 = 1027
      ; The button of the details, too narrow in Italian.
      System::Call '*(i, i, i, i) p .r2'
      System::Call 'user32::GetClientRect(p r0, p r2)'
      System::Call '*$2(i, i, i .r1, i .r4)'
      System::Free $2
      IntOp $1 $1 * 3
      IntOp $1 $1 / 2
      System::Call 'user32::SetWindowPos(p r0, p 0, i 0, i 0, i r1, i r4, i 0x16)'
    ${EndIf}
    Pop $4
    Pop $3
    Pop $2
    Pop $1
    Pop $0
  FunctionEnd

  ; Paints a window and all that it holds.
  Function ${UN}Paint
    Exch $0
    Push $1
    Push $2
    Push $3
    SetCtlColors $0 "${MUI_TEXTCOLOR}" "${MUI_BGCOLOR}"
    StrCpy $1 0
    ${Do}
      FindWindow $1 "" "" $0 $1
      ${If} $1 = 0
        ${ExitDo}
      ${EndIf}
      System::Call 'user32::GetClassNameW(p $1, w .r2, i 64)'
      System::Call 'uxtheme::#133(p $1, i 1)'
      ${If} $2 == "#32770"
        Push $1
        Call ${UN}Paint
        ${Continue}
      ${EndIf}
      ; Once for each: those around the pages stay from one page to the next. Japanese, Korean and Chinese have their own.
      System::Call 'user32::GetPropW(p r1, w "SemperFont") p .r3'
      ${If} $3 = 0
      ${AndIf} $LANGUAGE <> 1041
      ${AndIf} $LANGUAGE <> 1042
      ${AndIf} $LANGUAGE <> 2052
        System::Call 'user32::SetPropW(p r1, w "SemperFont", p 1)'
        Push $1
        Call ${UN}Font
      ${EndIf}
      ${If} $2 == "Button"
        System::Call 'user32::GetWindowLongW(p $1, i -16) i .r3'
        IntOp $3 $3 & 0xF
        ${If} $3 = 7
          ShowWindow $1 0 ; the frame around the folder
        ${ElseIf} $3 > 1
          ; A box to tick only takes our colours without its theme.
          System::Call 'uxtheme::SetWindowTheme(p $1, w " ", w " ")'
        ${Else}
          System::Call 'uxtheme::SetWindowTheme(p $1, w "DarkMode_Explorer", p 0)'
        ${EndIf}
        ; For a button, only what is around its corners.
        SetCtlColors $1 "${MUI_TEXTCOLOR}" "${MUI_BGCOLOR}"
      ${ElseIf} $2 == "Edit"
        System::Call 'uxtheme::SetWindowTheme(p $1, w "DarkMode_CFD", p 0)'
        SetCtlColors $1 "${MUI_TEXTCOLOR}" "2F343E"
      ${ElseIf} $2 == "msctls_progress32"
        System::Call 'uxtheme::SetWindowTheme(p $1, w " ", w " ")'
        SendMessage $1 0x409 0 0xE8AD74 ; its bar, in blue, green and red
        SendMessage $1 0x2001 0 0x3E342F
      ${ElseIf} $2 == "SysListView32"
        System::Call 'uxtheme::SetWindowTheme(p $1, w "DarkMode_Explorer", p 0)'
        SendMessage $1 0x1001 0 0x3E342F
        SendMessage $1 0x1026 0 0x3E342F
        SendMessage $1 0x1024 0 0xE5E0DC
      ${ElseIf} $2 == "Static"
        System::Call 'user32::GetWindowLongW(p $1, i -16) i .r3'
        IntOp $3 $3 & 0x1F
        ${If} $3 = 0xE
          Push $1
          Call ${UN}Smooth
        ${EndIf}
        SetCtlColors $1 "${MUI_TEXTCOLOR}" "${MUI_BGCOLOR}"
      ${EndIf}
    ${Loop}
    Pop $3
    Pop $2
    Pop $1
    Pop $0
  FunctionEnd

  ; The window around the pages, before the first one. Its title takes a colour from Windows 11 on.
  Function ${UN}Look
    System::Call 'uxtheme::#135(i 2)'
    System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 20, *i 1, i 4)'
    System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 35, *i 0x332C28, i 4)'
    System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 36, *i 0xE5E0DC, i 4)'
  FunctionEnd

  Function ${UN}PaintPage
    Push $HWNDPARENT
    Call ${UN}Paint
    ; The lines, and the name of the program that made the installer. MUI shows them again for each page.
    Push $0
    !insertmacro HIDE 1028
    !insertmacro HIDE 1256
    !insertmacro HIDE 1035
    !insertmacro HIDE 1036
    !insertmacro HIDE 1045
    Pop $0
  FunctionEnd
!macroend

!macro HIDE ID
  GetDlgItem $0 $HWNDPARENT ${ID}
  ShowWindow $0 0
!macroend

!insertmacro PAINT ""
!insertmacro PAINT "un."

; What each page calls when it is about to be seen, with ours added.
!macroundef MUI_PAGE_FUNCTION_CUSTOM
!macro MUI_PAGE_FUNCTION_CUSTOM TYPE
  !ifdef MUI_PAGE_CUSTOMFUNCTION_${TYPE}
    Call "${MUI_PAGE_CUSTOMFUNCTION_${TYPE}}"
    !undef MUI_PAGE_CUSTOMFUNCTION_${TYPE}
  !endif
  !if "${TYPE}" == "SHOW"
    Call ${MUI_PAGE_UNINSTALLER_FUNCPREFIX}PaintPage
  !endif
!macroend

; The page of Tauri for a Semper already there is not one of those. This is the last thing that it does.
!undef NSD_SetFocus
!define NSD_SetFocus "!insertmacro FOCUS "
!macro FOCUS CONTROL
  Call PaintPage
  System::Call "user32::SetFocus(p ${CONTROL})"
!macroend
