@echo off
rem Ajan Laboratuvari'ni baslatir ve tarayicida acar. Kapatmak icin bu pencereyi kapat.
title Ajan Laboratuvari
cd /d "%~dp0"
if not exist "packages\cli\dist\cli.mjs" (
  echo Ilk calistirma: paketler kuruluyor ve proje derleniyor, birkac dakika surebilir...
  call corepack pnpm install --filter "agents-office..." || goto :hata
  call corepack pnpm run lab:build || goto :hata
)
node packages\cli\bin\agents-office.mjs start --skin "%~dp0skins\gorsel-lab" --usage-dir "%~dp0token-panosu" %*
pause
exit /b

:hata
echo Kurulum tamamlanamadi. Node 20 veya ustu kurulu mu? Ustteki hataya bak.
pause
