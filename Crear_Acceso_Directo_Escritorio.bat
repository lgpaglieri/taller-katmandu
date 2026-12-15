@echo off
set "CURRENT_DIR=%~dp0"
set "CURRENT_DIR=%CURRENT_DIR:~0,-1%"

powershell -NoProfile -Command "$WshShell = New-Object -ComObject WScript.Shell; $Desktop = [System.Environment]::GetFolderPath('Desktop'); $Shortcut = $WshShell.CreateShortcut(\"$Desktop\Taller Katmandu (Web).lnk\"); $Shortcut.TargetPath = \"$env:CURRENT_DIR\Iniciar_Web.bat\"; $Shortcut.WorkingDirectory = \"$env:CURRENT_DIR\"; $Shortcut.IconLocation = \"$env:CURRENT_DIR\electron\icon.ico\"; $Shortcut.WindowStyle = 7; $Shortcut.Description = 'Taller Katmandu - Gestion de Carpinteria (Modo Web)'; $Shortcut.Save();"

echo Acceso directo creado en tu Escritorio: "Taller Katmandu (Web)"
