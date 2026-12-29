#!/bin/sh
[ -z "${IPKG_INSTROOT:-}" ] || exit 0
defaults=/etc/uci-defaults/@PACKAGE@
[ -f "$defaults" ] || exit 0
( . "$defaults" ) && rm -f "$defaults"
