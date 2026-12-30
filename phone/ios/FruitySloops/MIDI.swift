// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops: the FM-1 on the iPhone's USB, by CoreMIDI. It only carries bytes: what they say is the page's to know
// (phone/www/midi.js). A long message may come in pieces; the page puts them together (native.js).
import CoreMIDI
import Foundation

final class MIDI {
    struct Port { let id: String, name: String, out: Bool }
    var changed: () -> Void = {}                                // both called on the main thread
    var heard: (_ id: String, _ data: Data) -> Void = { _, _ in }
    private var client = MIDIClientRef(), input = MIDIPortRef(), output = MIDIPortRef()
    private var joined = Set<MIDIEndpointRef>()

    func start() throws {
        guard client == 0 else { return }
        try check(MIDIClientCreateWithBlock("Fruity Sloops" as CFString, &client) { [weak self] note in
            guard note.pointee.messageID == .msgSetupChanged else { return }
            DispatchQueue.main.async { self?.join(); self?.changed() }
        })
        try check(MIDIOutputPortCreate(client, "out" as CFString, &output))
        try check(MIDIInputPortCreateWithBlock(client, "in" as CFString, &input) { [weak self] list, from in
            let id = String(Int(bitPattern: from))
            var all = Data()
            for p in list.unsafeSequence() {
                let at = UnsafeRawPointer(p) + MemoryLayout<MIDIPacket>.offset(of: \MIDIPacket.data)!
                all.append(at.assumingMemoryBound(to: UInt8.self), count: Int(p.pointee.length))
            }
            DispatchQueue.main.async { self?.heard(id, all) }
        })
        join()
    }

    func ports() -> [Port] {
        (0..<MIDIGetNumberOfSources()).map { port(MIDIGetSource($0), out: false) } + (0..<MIDIGetNumberOfDestinations()).map { port(MIDIGetDestination($0), out: true) }
    }

    func send(_ data: Data, to id: String) throws {
        guard let to = (0..<MIDIGetNumberOfDestinations()).map({ MIDIGetDestination($0) }).first(where: { Self.id($0) == id }) else { throw Failure("The FM-1 was unplugged") }
        let room = data.count + 128
        let raw = UnsafeMutableRawPointer.allocate(byteCount: room, alignment: MemoryLayout<MIDIPacketList>.alignment)
        defer { raw.deallocate() }
        let list = raw.bindMemory(to: MIDIPacketList.self, capacity: 1)
        let first = MIDIPacketListInit(list)
        data.withUnsafeBytes { _ = MIDIPacketListAdd(list, room, first, 0, data.count, $0.bindMemory(to: UInt8.self).baseAddress!) }
        guard list.pointee.numPackets == 1 else { throw Failure("The message is too long") }
        try check(MIDISend(output, to, list))
    }

    /* every source is listened to; which one is the FM-1, the page finds out */
    private func join() {
        let now = Set((0..<MIDIGetNumberOfSources()).map { MIDIGetSource($0) })
        for s in now.subtracting(joined) { MIDIPortConnectSource(input, s, UnsafeMutableRawPointer(bitPattern: Int(Self.number(s)))) }
        joined = now
    }

    private func port(_ e: MIDIEndpointRef, out: Bool) -> Port {
        var s: Unmanaged<CFString>?
        MIDIObjectGetStringProperty(e, kMIDIPropertyDisplayName, &s)
        return Port(id: Self.id(e), name: s?.takeRetainedValue() as String? ?? "", out: out)
    }
    private static func number(_ e: MIDIEndpointRef) -> Int32 { var n: Int32 = 0; MIDIObjectGetIntegerProperty(e, kMIDIPropertyUniqueID, &n); return n }
    private static func id(_ e: MIDIEndpointRef) -> String { String(number(e)) }
    private func check(_ s: OSStatus) throws { if s != noErr { throw Failure("USB music devices could not be used (\(s))") } }
}

struct Failure: LocalizedError {
    let text: String
    init(_ text: String) { self.text = text }
    var errorDescription: String? { text }
}
