// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops: the iPhone app. The app itself is the web page in phone/www; this gives it what Safari does not have: the
// FM-1 over USB (MIDI.swift), real files and the share sheet (Bridge.swift).
import SwiftUI
import WebKit

@main
struct FruitySloopsApp: App {
    var body: some Scene {
        WindowGroup {
            Page().ignoresSafeArea().background(Color(red: 0x2d / 255, green: 0x35 / 255, blue: 0x3b / 255).ignoresSafeArea()).preferredColorScheme(.dark)
        }
    }
}

struct Page: UIViewRepresentable {
    func makeCoordinator() -> Bridge { Bridge() }

    func makeUIView(context: Context) -> WKWebView {
        let c = WKWebViewConfiguration()
        c.allowsInlineMediaPlayback = true
        c.mediaTypesRequiringUserActionForPlayback = []
        c.setURLSchemeHandler(context.coordinator, forURLScheme: Bridge.scheme)
        c.userContentController.addScriptMessageHandler(context.coordinator, contentWorld: .page, name: "fs")
        #if DEBUG
        if let js = ProcessInfo.processInfo.environment["FS_RUN"] { c.userContentController.addUserScript(WKUserScript(source: js, injectionTime: .atDocumentEnd, forMainFrameOnly: true)) }   // (the Mac build's test)
        #endif
        let w = WKWebView(frame: .zero, configuration: c)
        w.uiDelegate = context.coordinator
        w.scrollView.contentInsetAdjustmentBehavior = .never   // (the page keeps clear of the notch itself)
        w.scrollView.bounces = false
        w.isOpaque = false
        w.backgroundColor = .clear
        #if DEBUG
        w.isInspectable = true                                  // (Safari on the Mac: Develop > the iPhone)
        #endif
        context.coordinator.web = w
        w.load(URLRequest(url: URL(string: Bridge.scheme + "://app/index.html")!))
        return w
    }

    func updateUIView(_ w: WKWebView, context: Context) {}
}
