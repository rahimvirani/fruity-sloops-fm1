// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops: the FM-1 on the phone's USB, by Android's own MIDI. It only carries bytes: what they say is the page's to
// know (phone/www/midi.js). A long message may come in pieces; the page puts them together (native.js).
package io.github.rahimvirani.fruitysloops

import android.content.Context
import android.media.midi.MidiDevice
import android.media.midi.MidiDeviceInfo
import android.media.midi.MidiDeviceInfo.PortInfo
import android.media.midi.MidiInputPort
import android.media.midi.MidiManager
import android.media.midi.MidiOutputPort
import android.media.midi.MidiReceiver
import android.os.Handler
import android.util.Log

class Failure(text: String) : Exception(text)

/* all but send() on the main thread; changed and heard are called on it */
class Midi(context: Context, private val main: Handler, private val changed: () -> Unit, private val heard: (id: String, data: ByteArray) -> Unit) {
    class Port(val id: String, val name: String, val out: Boolean)
    private class Open(val device: MidiDevice, val from: List<MidiOutputPort>)
    private val midi = context.getSystemService(MidiManager::class.java)
    private val there = LinkedHashMap<Int, Open>()
    private val plugged = HashSet<Int>()                            // (opening one takes a while: it may be gone by then)
    private val to = HashMap<String, MidiInputPort>()               // (used by send too: locked)
    private var started = false

    private val watch = object : MidiManager.DeviceCallback() {
        override fun onDeviceAdded(d: MidiDeviceInfo) = open(d)
        override fun onDeviceRemoved(d: MidiDeviceInfo) { Log.i(TAG, "${d.id} gone"); plugged.remove(d.id); close(d.id); changed() }
    }

    @Suppress("DEPRECATION")                                        // (the ones that took their place are Android 13's)
    fun start() {
        if (started) return
        if (midi == null) throw Failure("This phone cannot use USB music devices")
        started = true
        midi.registerDeviceCallback(watch, main)
        midi.devices.forEach(::open)
    }

    fun stop() {
        if (started) midi?.unregisterDeviceCallback(watch)
        started = false
        plugged.clear()
        there.keys.toList().forEach(::close)
    }

    /* one that does not answer: opened again from the start */
    fun afresh(id: String) {
        val d = there[id.substringBefore(':').toInt()]?.device?.info ?: return
        Log.i(TAG, "${d.id} opened again"); close(d.id); open(d)
    }

    fun ports() = there.values.flatMap { o -> o.device.info.ports.map { Port(id(o.device.info, it), name(o.device.info, it), it.type == PortInfo.TYPE_INPUT) } }

    /* off the main thread: it waits when the cable is busy */
    fun send(d: ByteArray, id: String) {
        val p = synchronized(to) { to[id] } ?: again(id) ?: throw Failure("The FM-1 was unplugged, or another app is using it")
        p.send(d, 0, d.size)
    }

    /* what is plugged in is listened to; which one is the FM-1, the page finds out. (Other apps' instruments: only the tests') */
    private fun open(d: MidiDeviceInfo) {
        if (d.type != MidiDeviceInfo.TYPE_USB && !BuildConfig.DEBUG) return
        plugged.add(d.id)
        /* (Android throws when it is gone already, as with a loose cable, or in use. It may also say no, or nothing, while it
         * still lets go of it for this app as it was closed: tried until it is open or unplugged) */
        try { ask(d) } catch (e: RuntimeException) { Log.w(TAG, "${d.id} cannot be opened: ${e.message?.take(60)}") }
        main.postDelayed({ if (started && d.id in plugged && d.id !in there) open(d) }, 1500)
    }
    private fun ask(d: MidiDeviceInfo) {
        midi?.openDevice(d, { device ->
            if (device == null) { Log.w(TAG, "${d.id} cannot be opened yet"); return@openDevice }
            if (!started || d.id !in plugged || there.containsKey(d.id)) { runCatching { device.close() }; return@openDevice }
            /* (its ports throw too, when it is only just there or no longer: closed again, and tried again by open) */
            try { join(d, device) } catch (e: RuntimeException) { Log.w(TAG, "${d.id} has no ports yet: ${e.message?.take(60)}"); if (there.containsKey(d.id)) close(d.id) else runCatching { device.close() }; return@openDevice }
            changed()
        }, main)
    }
    private fun join(d: MidiDeviceInfo, device: MidiDevice) {
        val from = d.ports.filter { it.type == PortInfo.TYPE_OUTPUT }.mapNotNull { p ->
            device.openOutputPort(p.portNumber)?.also { o ->
                o.connect(object : MidiReceiver() {
                    override fun onSend(msg: ByteArray, offset: Int, count: Int, timestamp: Long) {
                        val b = msg.copyOfRange(offset, offset + count)
                        main.post { if (there.containsKey(d.id)) heard(id(d, p), b) }
                    }
                })
            }
        }
        there[d.id] = Open(device, from)
        for (p in d.ports) if (p.type == PortInfo.TYPE_INPUT) device.openInputPort(p.portNumber)?.let { synchronized(to) { to[id(d, p)] = it } }
        Log.i(TAG, "${d.id} open: ${from.size} of ${d.outputPortCount} heard, ${synchronized(to) { to.keys.count { it.startsWith("${d.id}:") } }} of ${d.inputPortCount} to send to")
    }

    /* a port another app had: free by now? */
    private fun again(id: String): MidiInputPort? = synchronized(to) {
        val l = id.split(":")
        there[l[0].toInt()]?.device?.let { runCatching { it.openInputPort(l[2].toInt()) }.getOrNull() }?.also { to[id] = it }
    }

    private fun close(n: Int) {
        val o = there.remove(n) ?: return
        synchronized(to) { to.keys.filter { it.startsWith("$n:") }.forEach { k -> to.remove(k)?.let { runCatching { it.close() } } } }
        o.from.forEach { runCatching { it.close() } }
        runCatching { o.device.close() }
    }

    private fun id(d: MidiDeviceInfo, p: PortInfo) = "${d.id}:${p.type}:${p.portNumber}"
    private fun name(d: MidiDeviceInfo, p: PortInfo): String {
        val n = d.properties.getString(MidiDeviceInfo.PROPERTY_NAME) ?: d.properties.getString(MidiDeviceInfo.PROPERTY_PRODUCT) ?: ""
        return if (p.portNumber == 0) n else "$n ${p.portNumber + 1}"
    }
    private companion object { const val TAG = "FruityMidi" }
}
