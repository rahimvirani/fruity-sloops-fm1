// SPDX-License-Identifier: GPL-3.0-only
package io.github.rahimvirani.fruitysloops.fm1

import android.media.midi.MidiDeviceService
import android.media.midi.MidiReceiver
import java.net.Socket
import java.util.concurrent.LinkedBlockingQueue
import kotlin.concurrent.thread

class Cable : MidiDeviceService() {
    private val out = LinkedBlockingQueue<ByteArray>()
    @Volatile private var here = true

    override fun onGetInputPortReceivers(): Array<MidiReceiver> = arrayOf(object : MidiReceiver() {
        override fun onSend(d: ByteArray, at: Int, n: Int, time: Long) { out.put(d.copyOfRange(at, at + n)) }
    })
    override fun onCreate() {
        super.onCreate()
        thread { while (here) try {
            Socket("127.0.0.1", 8643).use { s ->                       // (adb reverse: the computer's)
                s.tcpNoDelay = true
                val w = thread { try { while (true) s.getOutputStream().write(out.take()) } catch (e: Exception) { } }
                val d = ByteArray(4096)
                while (here) { val n = s.getInputStream().read(d); if (n < 0) break; outputPortReceivers[0].send(d, 0, n) }
                w.interrupt()
            }
        } catch (e: Exception) { Thread.sleep(200) } }
    }
    override fun onDestroy() { here = false; super.onDestroy() }
}
