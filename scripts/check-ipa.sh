#!/usr/bin/env bash
# Paketi açıp eksiksiz olduğunu doğrular; eksik varsa derleme kırmızı olur. Özet, Actions sayfasında görünür.
set -euo pipefail

ipa=$1
version=$2
dir=$(mktemp -d)
unzip -q "$ipa" -d "$dir"
app=$dir/Payload/App.app
info() { plutil -extract "$1" raw -o - "$app/Info.plist"; }

test "$(info CFBundleShortVersionString)" = "$version"

binary=$app/$(info CFBundleExecutable)
test -x "$binary"
archs=$(lipo -archs "$binary")
[[ $archs == *arm64* ]]

# Web dosyaları www/ ile bire bir aynı olmalı.
count=0
while IFS= read -r file; do
  cmp "www/$file" "$app/public/$file"
  count=$((count + 1))
done < <(cd www && find . -type f)

# Titreşim eklentisi hem pakette hem de Capacitor'ın açılışta yüklediği listede olmalı.
test -x "$app/Frameworks/CapacitorHaptics.framework/CapacitorHaptics"
plutil -extract packageClassList json -o - "$app/capacitor.config.json" | grep -q HapticsPlugin
otool -L "$binary" | grep -q CapacitorHaptics

icon=$(info CFBundleIcons.CFBundlePrimaryIcon.CFBundleIconName)
xcrun assetutil --info "$app/Assets.car" | grep -q "\"Name\" : \"$icon\""
cmp icons/ios-app-icon.png ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png
icon_file=$(find "$app" -maxdepth 1 -name "$icon*.png" | head -1)
test -s "$icon_file"

if codesign -d "$app" 2>/dev/null; then signed=imzalı; else signed=imzasız; fi

echo "::notice title=IPA kontrolü::$(info CFBundleDisplayName) $version ($(info CFBundleVersion)) | $(info CFBundleIdentifier) | iOS $(info MinimumOSVersion)+ | $archs | $signed | web dosyası: $count | simge: $(basename "$icon_file") | durum çubuğu: $(info UIStatusBarStyle) | frameworks: $(ls "$app/Frameworks" | tr '\n' ' ') | $(du -h "$ipa" | cut -f1)"
