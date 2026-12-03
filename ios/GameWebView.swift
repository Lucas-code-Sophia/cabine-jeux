import SwiftUI
import WebKit
import Combine

// Le dossier « avion-jeux » est ajouté à Xcode comme folder reference (dossier bleu).
final class LocalFiles: NSObject, WKURLSchemeHandler {
    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url,
              let root = Bundle.main.resourceURL?.appendingPathComponent("avion-jeux", isDirectory: true) else { task.didFailWithError(URLError(.fileDoesNotExist)); return }
        let path = url.path.removingPercentEncoding ?? url.path
        let file = root.appendingPathComponent(String(path.drop(while: { $0 == "/" }))).standardizedFileURL
        guard file.path.hasPrefix(root.standardizedFileURL.path + "/"), let data = try? Data(contentsOf: file) else { task.didFailWithError(URLError(.fileDoesNotExist)); return }
        let types = ["html":"text/html", "css":"text/css", "mjs":"text/javascript", "js":"text/javascript", "json":"application/json"]
        let mime = types[file.pathExtension] ?? "application/octet-stream"
        let response = URLResponse(url: url, mimeType: mime, expectedContentLength: data.count, textEncodingName: "utf-8")
        task.didReceive(response); task.didReceive(data); task.didFinish()
    }
    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) { }
}

struct GameWebView: UIViewRepresentable {
    func makeCoordinator() -> Coordinator { Coordinator() }
    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(LocalFiles(), forURLScheme: "cabine")
        config.userContentController.add(context.coordinator, name: "bluetooth")
        let web = WKWebView(frame: .zero, configuration: config)
        context.coordinator.web = web
        web.isOpaque = false
        web.load(URLRequest(url: URL(string: "cabine://local/web/index.html")!))
        return web
    }
    func updateUIView(_ uiView: WKWebView, context: Context) { }
    final class Coordinator: NSObject, WKScriptMessageHandler {
        let session = BluetoothSession()
        weak var web: WKWebView?
        var observers = Set<AnyCancellable>()
        override init() {
            super.init()
            session.onMessage = { [weak self] value in self?.emit(["type":"message", "data":value]) }
            session.$status.combineLatest(session.$connected).receive(on: DispatchQueue.main).sink { [weak self] status, connected in
                self?.emit(["type":"status", "status":status, "connected":connected])
            }.store(in: &observers)
        }
        func emit(_ object: [String: Any]) {
            guard JSONSerialization.isValidJSONObject(object), let data = try? JSONSerialization.data(withJSONObject: object), let json = String(data: data, encoding: .utf8) else { return }
            web?.evaluateJavaScript("window.dispatchEvent(new CustomEvent('cabine-bluetooth', {detail: \(json)}))", completionHandler: nil)
        }
        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
            guard let body = message.body as? [String: Any], let cmd = body["cmd"] as? String else { return }
            switch cmd {
            case "start": if let role = body["role"] as? String, role == "host" || role == "guest" { session.start(role) }
            case "stop": session.stop()
            case "send": if let value = body["data"] as? String, !session.send(value) { emit(["type":"error", "status":session.status]) }
            default: break
            }
        }
    }
}
