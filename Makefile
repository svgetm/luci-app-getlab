PKG_VERSION:=0.3.0
PKG_RELEASE:=1
PKG_LICENSE:=Apache-2.0
PKG_LICENSE_FILES:=LICENSE

.PHONY: all
all:
	cd $(dir $(lastword $(MAKEFILE_LIST))) && bash scripts/build.sh $(TARGET)
