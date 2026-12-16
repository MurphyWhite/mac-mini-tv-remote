#!/bin/zsh
cd "${0:A:h}" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
agent="$HOME/Library/LaunchAgents/local.livingroom.remote.plist"
if [[ -f "$agent" ]]; then
  service=$(/usr/libexec/PlistBuddy -c 'Print :ProgramArguments:1' "$agent" 2>/dev/null)
  if [[ -f "${service:h}/pairing.mjs" ]]; then cd "${service:h}" || exit 1; fi
fi
node pairing.mjs
