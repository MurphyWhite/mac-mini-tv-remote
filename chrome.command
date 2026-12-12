#!/bin/sh
if [ "$(/usr/sbin/sysctl -n hw.optional.arm64 2>/dev/null)" = 1 ]; then
  exec /usr/bin/arch -arm64 "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" "$@"
fi
exec "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" "$@"
