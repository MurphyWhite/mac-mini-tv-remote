#!/bin/zsh
set -eu
cd "${0:A:h}"
app="$HOME/Applications/MacTV.app"
mkdir -p "$app/Contents/"{MacOS,Resources}
arch -arm64 swiftc -target arm64-apple-macosx14.0 Navigation.swift MacTV.swift -o "$app/Contents/MacOS/MacTV"
cp Assets/* "$app/Contents/Resources/"
cp Info.plist "$app/Contents/"
codesign -fs - "$app"
