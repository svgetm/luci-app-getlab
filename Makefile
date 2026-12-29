include $(TOPDIR)/rules.mk

LUCI_TITLE:=GetLab dashboard
LUCI_DEPENDS:=+luci-base +rpcd-mod-luci +rpcd-mod-ucode +ucode-mod-fs
LUCI_PKGARCH:=all
PKG_VERSION:=0.2.0
PKG_RELEASE:=7
PKG_LICENSE:=Apache-2.0
PKG_LICENSE_FILES:=LICENSE
GETLAB_CONTEXT_VERSION:=0.1.0-r6

include ../../luci.mk
