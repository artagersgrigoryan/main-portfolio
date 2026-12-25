#!/usr/bin/env bash
# Installs the headless Chromium that scripts/prerender-bodies.mjs drives.
#
# Vercel builds on Amazon Linux 2023, whose image does not ship the shared
# libraries Chromium links against. Without them the browser dies on launch
# ("libnspr4.so: cannot open shared object file") and prerender-bodies.mjs —
# fail-soft by design — quietly deploys head-only pages. That is what happened
# from the day body prerendering shipped: every page reached crawlers with ~10
# words in it. The list below is exactly what `ldd` reports missing for
# chrome-headless-shell on a clean amazonlinux:2023 image, plus fontconfig and
# one font: with no font on the machine Chromium launches, then crashes on the
# first page it opens.
#
# Only runs dnf where dnf exists (Vercel, any RHEL-family CI). macOS and
# Debian-family machines skip that part and just download the browser.
set -u

if command -v dnf >/dev/null 2>&1; then
  echo "install-browser: installing Chromium's system libraries with dnf"
  SUDO=""
  [ "$(id -u)" != "0" ] && command -v sudo >/dev/null 2>&1 && SUDO="sudo"
  $SUDO dnf install -y -q \
    nspr nss nss-util atk at-spi2-atk at-spi2-core dbus-libs alsa-lib \
    libX11 libXcomposite libXdamage libXext libXfixes libXrandr libxcb \
    libxkbcommon mesa-libgbm systemd-libs fontconfig dejavu-sans-fonts \
    || echo "install-browser: dnf install FAILED — prerender-bodies will likely skip"
fi

PLAYWRIGHT_BROWSERS_PATH=0 npx playwright install chromium \
  || echo "install-browser: browser download FAILED — prerender-bodies will likely skip"

# Never fail the build here: prerender-bodies.mjs decides what a missing
# browser means, and it reports it loudly.
exit 0
