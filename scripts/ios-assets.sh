#!/usr/bin/env bash
# "cap add ios" sonrası: Capacitor'ın hazır simge ve açılış resmini oyununkilerle değiştirir.
set -euo pipefail

assets=ios/App/App/Assets.xcassets
cp icons/ios-app-icon.png "$assets/AppIcon.appiconset/AppIcon-512@2x.png"
for name in splash-2732x2732 splash-2732x2732-1 splash-2732x2732-2; do
  cp icons/ios-splash.png "$assets/Splash.imageset/$name.png"
done

# Üst çubuk koyu camın üstünde kalıyor: saat ve pil beyaz görünsün.
plutil -replace UIStatusBarStyle -string UIStatusBarStyleLightContent ios/App/App/Info.plist
