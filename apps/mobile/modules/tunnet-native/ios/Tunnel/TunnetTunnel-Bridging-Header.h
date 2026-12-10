#import <stdint.h>
#import <string.h>
#import <sys/ioctl.h>
#import <sys/socket.h>
#import <unistd.h>

#import "tunnet_mobile.h"

// The iOS SDK omits <sys/kern_control.h>; these mirror its definitions.
#define TUNNET_CTLIOCGINFO 0xc0644e03UL
struct tunnet_ctl_info {
  uint32_t ctl_id;
  char ctl_name[96];
};
struct tunnet_sockaddr_ctl {
  uint8_t sc_len;
  uint8_t sc_family;
  uint16_t ss_sysaddr;
  uint32_t sc_id;
  uint32_t sc_unit;
  uint32_t sc_reserved[5];
};

// A duplicate of the provider's utun descriptor, or -1.
//
// NEPacketTunnelProvider exposes packets only through packetFlow, and the
// agent needs a descriptor. The utun socket is found by its control id, the
// approach WireGuardKit uses (WireGuardAdapter.swift, MIT).
static inline int32_t tunnet_dup_utun_fd(void) {
  struct tunnet_ctl_info info = {0};
  strlcpy(info.ctl_name, "com.apple.net.utun_control", sizeof(info.ctl_name));
  for (int fd = 0; fd <= 1024; fd++) {
    struct tunnet_sockaddr_ctl addr = {0};
    socklen_t len = sizeof(addr);
    if (getpeername(fd, (struct sockaddr *)&addr, &len) != 0 ||
        addr.sc_family != AF_SYSTEM) {
      continue;
    }
    if (info.ctl_id == 0 && ioctl(fd, TUNNET_CTLIOCGINFO, &info) != 0) {
      continue;
    }
    if (addr.sc_id == info.ctl_id) {
      return dup(fd);
    }
  }
  return -1;
}
