// SPDX-License-Identifier: GPL-3.0-only
package io.github.rahimvirani.fruitysloops.fm1

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.media.midi.MidiDeviceInfo
import android.media.midi.MidiManager
import android.media.midi.MidiReceiver
import android.os.Bundle
import android.util.Log
import java.io.Closeable
import java.net.Socket
import java.util.concurrent.LinkedBlockingQueue
import kotlin.concurrent.thread

/* Tells Android of the FM-1 with the call that Android's own USB part makes, which is hidden from apps (the test allows it).
 * (Not a MidiDeviceService: Android starts that one only as it is opened, and at times never does, which USB cannot have) */
class Cable : Service() {
    private var plug: Plug? = null
    override fun onBind(i: Intent?) = null
    /* --ez in true: plugged in. false: unplugged. --ei loose 20: in and out so many times at once, then out */
    override fun onStartCommand(i: Intent?, flags: Int, id: Int): Int {
        getSystemService(NotificationManager::class.java).createNotificationChannel(NotificationChannel("fm1", "FM-1", NotificationManager.IMPORTANCE_LOW))
        startForeground(1, Notification.Builder(this, "fm1").setSmallIcon(android.R.drawable.stat_sys_headset).setContentTitle("The tests' FM-1").build())
        plug?.close(); plug = null
        repeat(i?.getIntExtra("loose", 0) ?: 0) { Plug().close() }
        if (i?.getBooleanExtra("in", false) == true) plug = Plug()
        Log.i("FruityFM1", if (plug != null) "plugged in" else "unplugged")
        return START_NOT_STICKY
    }
    override fun onDestroy() { plug?.close(); super.onDestroy() }

    private inner class Plug : Closeable {
        private val out = LinkedBlockingQueue<ByteArray>()
        @Volatile private var here = true
        @Volatile private var line: Socket? = null
        private val server: Closeable
        init {
            val from = arrayOf<MidiReceiver>(object : MidiReceiver() {
                override fun onSend(d: ByteArray, at: Int, n: Int, time: Long) { out.put(d.copyOfRange(at, at + n)) }
            })
            val about = Bundle().apply { putString("manufacturer", "Felucca"); putString("product", "FM-1 SLOOP 3"); putString("name", "FM-1 SLOOP 3") }
            val f = MidiManager::class.java.declaredMethods.first { it.name == "createDeviceServer" }
            val a = mutableListOf<Any?>(from, 1, arrayOf("in"), arrayOf("out"), about, MidiDeviceInfo.TYPE_VIRTUAL)
            if (f.parameterCount == 8) a.add(-1)                          // (from Android 13: the protocol, -1: MIDI 1.0)
            a.add(null)
            server = f.invoke(getSystemService(MidiManager::class.java), *a.toTypedArray()) as Closeable
            @Suppress("UNCHECKED_CAST") val to = (server.javaClass.getMethod("getOutputPortReceivers").invoke(server) as Array<MidiReceiver>)[0]
            thread { while (here) try {
                Socket("127.0.0.1", 8643).use { s ->                       // (adb reverse: the computer's)
                    line = s; s.tcpNoDelay = true
                    val w = thread { try { while (true) s.getOutputStream().write(out.take()) } catch (e: Exception) { } }
                    try { val d = ByteArray(4096); while (here) { val n = s.getInputStream().read(d); if (n < 0) break; to.send(d, 0, n) } } finally { w.interrupt() }
                }
            } catch (e: Exception) { if (here) Thread.sleep(200) } }
        }
        override fun close() { here = false; server.close(); runCatching { line?.close() } }
    }
}
