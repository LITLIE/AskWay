; The build-only executable writes the uninstaller next to itself. It must
; never select a default user or Program Files directory while packaging.
!macro customHeader
  !ifdef BUILD_UNINSTALLER
    InstallDir "$EXEDIR"
  !endif
!macroend
