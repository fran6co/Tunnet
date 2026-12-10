// C ABI of the Tunnet agent for an iOS Packet Tunnel extension.
//
// Implemented in crates/tunnet-mobile/src/ios_bridge.rs. Commands and results
// are protobuf messages from proto/tunnet/agent.proto.

#ifndef TUNNET_MOBILE_H
#define TUNNET_MOBILE_H

#include <stddef.h>
#include <stdint.h>

// Bytes owned by the agent. Release with tunnet_buf_free. `ptr` is NULL when
// `len` is 0.
typedef struct {
  uint8_t *ptr;
  size_t len;
} TunnetBuf;

typedef struct {
  const char *destination;
  const char *mask;
} TunnetRoute;

// Tunnel the agent needs. Every pointer is valid only during the call.
typedef struct {
  const char *const *addresses;
  size_t addresses_len;
  const TunnetRoute *routes;
  size_t routes_len;
  const char *const *dns;
  size_t dns_len;
  uint16_t mtu;
} TunnetTunRequest;

// Seal failures, returned negated by `wrap` and `unwrap`.
typedef enum {
  TUNNET_SEAL_KEY_UNAVAILABLE = 1,
  TUNNET_SEAL_KEY_INVALIDATED = 2,
  TUNNET_SEAL_CIPHERTEXT_INVALID = 3,
  TUNNET_SEAL_DECRYPT_FAILED = 4,
  TUNNET_SEAL_OPERATION_FAILED = 5,
  TUNNET_SEAL_UNSUPPORTED = 6,
} TunnetSealError;

// Wrapping may add at most this many bytes to its input.
#define TUNNET_SEAL_OVERHEAD 256

// Callbacks into the extension. The agent calls them from its own threads, so
// they must be thread-safe, and `ctx` must stay valid until tunnet_stop
// returns.
typedef struct {
  void *ctx;
  // Apply the tunnel settings, then return a descriptor for the utun device
  // that the agent will own and close (dup the provider's), or -1.
  int32_t (*establish)(void *ctx, const TunnetTunRequest *request);
  // The agent closed its descriptor: withdraw the routes and DNS from
  // `establish`.
  void (*release)(void *ctx);
  // Encrypt or decrypt `input` into `output` with a key that never leaves the
  // device. Return the output length, or a negated TunnetSealError.
  int32_t (*wrap)(void *ctx, const uint8_t *input, size_t input_len,
                  uint8_t *output, size_t output_cap);
  int32_t (*unwrap)(void *ctx, const uint8_t *input, size_t input_len,
                    uint8_t *output, size_t output_cap);
} TunnetHost;

typedef enum {
  TUNNET_WAIT_SNAPSHOT = 0,
  TUNNET_WAIT_TIMED_OUT = 1,
  TUNNET_WAIT_STOPPED = 2,
} TunnetWait;

// Start the agent. Blocks, and may call `establish` before returning, so do
// not call it from the queue that applies tunnel settings. Returns NULL on
// success, otherwise a message to release with tunnet_string_free.
char *tunnet_start(const char *state_dir, const char *device_name,
                   TunnetHost host);

// Stop the agent. Harmless when it is not running.
void tunnet_stop(void);

// Run one encoded Command and return its encoded NativeResult. Blocks until
// the agent answers.
TunnetBuf tunnet_command(const uint8_t *request, size_t request_len);

// Wait up to `timeout_ms` for a Snapshot newer than `seen` (0 for the first).
// On TUNNET_WAIT_SNAPSHOT, `seq` and `snapshot` are set and the caller frees
// `snapshot`.
TunnetWait tunnet_snapshot_wait(uint64_t seen, uint32_t timeout_ms,
                                uint64_t *seq, TunnetBuf *snapshot);

void tunnet_buf_free(TunnetBuf buf);
void tunnet_string_free(char *message);

#endif
