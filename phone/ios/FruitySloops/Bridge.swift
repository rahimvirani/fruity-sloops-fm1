// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops: what the page asks of the iPhone (phone/www/native.js says what): its own files, the FM-1, the share
// sheet. The library is the app's Documents folder: the Files app shows it, under On My iPhone > Fruity Sloops, and the
// iPhone's own backup takes it.
import UIKit
import WebKit

final class Bridge: NSObject, WKScriptMessageHandlerWithReply, WKURLSchemeHandler, WKUIDelegate {
    static let scheme = "fruitysloops"
    weak var web: WKWebView?
    private let midi = MIDI(), files = FileManager.default
    private let home = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]

    override init() {
        super.init()
        midi.changed = { [weak self] in self?.tell("ports", self?.ports() ?? []) }
        midi.heard = { [weak self] id, d in self?.tell("midi", id, d.base64EncodedString()) }
    }

    // MARK: the page asks

    func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage, replyHandler: @escaping @MainActor @Sendable (Any?, String?) -> Void) {
        guard let q = message.body as? [String: Any], let op = q["op"] as? String else { replyHandler(nil, "Not understood"); return }
        do {
            switch op {
            case "midi": try midi.start(); replyHandler(ports(), nil)
            case "send": try midi.send(bytes(q), to: text(q, "id")); replyHandler(true, nil)
            case "awake": UIApplication.shared.isIdleTimerDisabled = q["on"] as? Bool ?? false; replyHandler(true, nil)   // (a locked iPhone stops the app)
            case "list": replyHandler(try list(), nil)
            case "read": replyHandler(try Data(contentsOf: place(text(q, "path"))).base64EncodedString(), nil)
            case "write":
                let to = try place(text(q, "path"))
                try files.createDirectory(at: to.deletingLastPathComponent(), withIntermediateDirectories: true)
                if q["more"] as? Bool == true {                          // (a long file, the pieces after its first)
                    let f = try FileHandle(forWritingTo: to); defer { try? f.close() }
                    try f.seekToEnd(); try f.write(contentsOf: bytes(q))
                } else { try bytes(q).write(to: to, options: .atomic) }
                replyHandler(true, nil)
            case "remove":
                let at = try place(text(q, "path")); try files.removeItem(at: at); tidy(at); replyHandler(true, nil)
            case "move":
                let from = try place(text(q, "from")), to = try place(text(q, "to"))
                try files.createDirectory(at: to.deletingLastPathComponent(), withIntermediateDirectories: true)
                try files.moveItem(at: from, to: to); tidy(from); replyHandler(true, nil)
            case "share":
                guard let l = q["files"] as? [[String: Any]] else { throw Failure("Nothing to share") }
                try share(l.map { (try place(text($0, "path")), try text($0, "name")) }) { replyHandler(true, nil) }
            default: replyHandler(nil, "Not understood: " + op)
            }
        } catch { replyHandler(nil, error.localizedDescription) }
    }
    private func text(_ q: [String: Any], _ k: String) throws -> String { guard let s = q[k] as? String else { throw Failure("Nothing given for " + k) }; return s }
    private func bytes(_ q: [String: Any]) throws -> Data { guard let d = Data(base64Encoded: try text(q, "data")) else { throw Failure("Damaged data") }; return d }

    // MARK: its files

    /* a path of the library, never outside it */
    private func place(_ path: String) throws -> URL {
        let p = path.split(separator: "/", omittingEmptySubsequences: false).map(String.init)
        guard path == ".library.json" || (p.count > 1 && ["Projects", "Sounds", "Samples", "Export"].contains(p[0]) && !p.contains { $0.isEmpty || $0 == "." || $0 == ".." }) else { throw Failure("Not a file of the library: " + path) }
        return p.reduce(home) { $0.appendingPathComponent($1) }
    }
    private func list() throws -> [[String: Any]] {
        try files.subpathsOfDirectory(atPath: home.path).compactMap { p in
            let a = try? files.attributesOfItem(atPath: home.appendingPathComponent(p).path)
            return a?[.type] as? FileAttributeType == .typeRegular ? ["path": p, "size": a?[.size] as? Int ?? 0] : nil
        }
    }
    /* a project's folder goes with its last file, and an export's */
    private func tidy(_ gone: URL) {
        let d = gone.deletingLastPathComponent()
        guard ["Projects", "Export"].contains(d.deletingLastPathComponent().lastPathComponent), let l = try? files.contentsOfDirectory(atPath: d.path), l.allSatisfy({ $0 == ".DS_Store" }) else { return }
        try? files.removeItem(at: d)
    }
    private func share(_ l: [(URL, String)], done: @escaping () -> Void) throws {
        guard var on = web?.window?.rootViewController else { throw Failure("Try again in a moment") }
        while let up = on.presentedViewController { on = up }
        let dir = files.temporaryDirectory.appendingPathComponent(UUID().uuidString); try files.createDirectory(at: dir, withIntermediateDirectories: true)
        let copies = try l.map { file, name in let to = dir.appendingPathComponent(name.replacingOccurrences(of: "/", with: " ")); try files.copyItem(at: file, to: to); return to }
        let s = UIActivityViewController(activityItems: copies, applicationActivities: nil)
        s.completionWithItemsHandler = { [files] _, _, _, _ in try? files.removeItem(at: dir); done() }
        if let v = web { s.popoverPresentationController?.sourceView = v; s.popoverPresentationController?.sourceRect = CGRect(x: v.bounds.midX, y: v.bounds.maxY - 80, width: 1, height: 1) }   // (an iPad asks where)
        on.present(s, animated: true)
    }

    // MARK: the page told

    private func ports() -> [[String: String]] { midi.ports().map { ["id": $0.id, "name": $0.name, "dir": $0.out ? "out" : "in"] } }
    private func tell(_ what: String, _ args: Any...) {
        guard let d = try? JSONSerialization.data(withJSONObject: args), let s = String(data: d, encoding: .utf8) else { return }
        web?.evaluateJavaScript("window.fsNative && fsNative.\(what)(...\(s))")
    }

    /* the microphone, for its own page only: the iPhone asks the person itself, once */
    func webView(_ w: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType, decisionHandler: @escaping @MainActor @Sendable (WKPermissionDecision) -> Void) {
        decisionHandler(origin.protocol == Bridge.scheme && type == .microphone ? .grant : .deny)
    }

    // MARK: the page itself, from the app's bundle

    func webView(_ w: WKWebView, start task: WKURLSchemeTask) {
        let types = ["html": "text/html", "js": "text/javascript", "css": "text/css", "wasm": "application/wasm", "svg": "image/svg+xml", "png": "image/png"]
        guard let url = task.request.url, let www = Bundle.main.resourceURL?.appendingPathComponent("www"),
              case let f = www.appendingPathComponent(url.path).standardizedFileURL, f.path.hasPrefix(www.standardizedFileURL.path + "/"), let d = try? Data(contentsOf: f),
              let r = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: ["Content-Type": (types[f.pathExtension] ?? "application/octet-stream") + (["html", "js", "css"].contains(f.pathExtension) ? "; charset=utf-8" : ""), "Content-Length": String(d.count)])
        else { task.didFailWithError(URLError(.fileDoesNotExist)); return }
        task.didReceive(r); task.didReceive(d); task.didFinish()
    }
    func webView(_ w: WKWebView, stop task: WKURLSchemeTask) {}
}
