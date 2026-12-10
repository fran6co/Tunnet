package io.tunnet.android

/**
 * Serialized Service command policy. Actual runtime state is native;
 * [wanted] is persisted user intent.
 */
object VpnHostPolicy {
    const val ACTION_CONNECT = "io.tunnet.android.CONNECT"
    const val ACTION_DISCONNECT = "io.tunnet.android.DISCONNECT"

    enum class Command {
        Attach,
        Stop,
    }

    data class Decision(
        val command: Command,
        val sticky: Boolean,
        val wanted: Boolean,
    )

    fun decide(action: String?, wanted: Boolean): Decision {
        return when (action) {
            ACTION_DISCONNECT -> Decision(
                command = Command.Stop,
                sticky = false,
                wanted = false,
            )
            ACTION_CONNECT -> Decision(
                command = Command.Attach,
                sticky = true,
                wanted = true,
            )
            else -> {
                if (wanted) {
                    Decision(
                        command = Command.Attach,
                        sticky = true,
                        wanted = true,
                            )
                } else {
                    Decision(
                        command = Command.Stop,
                        sticky = false,
                        wanted = false,
                            )
                }
            }
        }
    }
}
