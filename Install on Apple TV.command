#!/bin/zsh
set -euo pipefail
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

echo 'Letar efter en ansluten Apple TV i Xcode…'
tv=$(xcrun xcdevice list --timeout 8 | node -e '
 const devices = JSON.parse(require("node:fs").readFileSync(0, "utf8"))
 const tvs = devices.filter(d => d.platform === "com.apple.platform.appletvos" &&
                            !d.simulator && d.available && d.identifier)
 if (tvs.length !== 1) {
   console.error(tvs.length ? "Flera Apple TV hittades. Välj rätt enhet i Xcode och tryck ⌘R." :
     "Ingen tillgänglig Apple TV. Väck enheten och kontrollera anslutningen i Xcode → Devices and Simulators.")
   process.exit(1)
 }
 console.error("Installerar The Last Alibi på " + tvs[0].name)
 console.log(tvs[0].identifier)
')
if [[ ! -d node_modules/three ]]; then npm ci --omit=dev; fi
npm run build:tv
derived="$HOME/Library/Developer/Xcode/DerivedData/TheLastAlibi-DeviceBuild"
xcodebuild -quiet -project tvOS/TheLastAlibi.xcodeproj -scheme TheLastAlibi \
  -configuration Debug -destination "platform=tvOS,id=$tv" \
  -derivedDataPath "$derived" -allowProvisioningUpdates build
app="$derived/Build/Products/Debug-appletvos/TheLastAlibi.app"
bundle=$(/usr/bin/plutil -extract CFBundleIdentifier raw "$app/Info.plist")
[[ "$bundle" == "se.brattoo.TheLastAlibi" && -f "$app/Assets.car" ]] || exit 1
/usr/bin/codesign --verify --strict "$app"
xcrun devicectl device install app --device "$tv" "$app"
xcrun devicectl device process launch --device "$tv" --terminate-existing "$bundle"
echo "The Last Alibi har startats. Skanna QR-koden på tv:n för att ansluta."
