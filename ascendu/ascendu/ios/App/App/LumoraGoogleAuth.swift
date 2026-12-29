import Capacitor
import GoogleSignIn
import UIKit
import WebKit

class LumoraViewController: CAPBridgeViewController {
    private var pageBackgroundObservation: NSKeyValueObservation?
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        if let webView = bridge?.webView {
            webView.scrollView.showsVerticalScrollIndicator = false
            webView.scrollView.showsHorizontalScrollIndicator = false
            // Keep the native area exposed by keyboard resizing in the page theme.
            pageBackgroundObservation = webView.observe(\.underPageBackgroundColor, options: [.initial, .new]) { [weak self] webView, _ in
                let color = webView.underPageBackgroundColor
                self?.view.backgroundColor = color
                webView.scrollView.backgroundColor = color
            }
        }
        bridge?.registerPluginInstance(LumoraStudyStore())
        bridge?.registerPluginInstance(LumoraGoogleAuth())
        bridge?.registerPluginInstance(LumoraAppleAuth())
        bridge?.registerPluginInstance(LumoraBuildInfo())
        bridge?.registerPluginInstance(LumoraMenu())
        bridge?.registerPluginInstance(LumoraTimerActivity())
    }
}

@objc(LumoraBuildInfo)
final class LumoraBuildInfo: CAPPlugin, CAPBridgedPlugin {
    let identifier = "LumoraBuildInfo"
    let jsName = "LumoraBuildInfo"
    let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "get", returnType: CAPPluginReturnPromise)]

    @objc func get(_ call: CAPPluginCall) {
        #if DEBUG
        let debug = true
        #else
        let debug = false
        #endif
        call.resolve(["debug": debug, "adMobAppId": Bundle.main.object(forInfoDictionaryKey: "GADApplicationIdentifier") as? String ?? ""])
    }
}

@objc(LumoraGoogleAuth)
final class LumoraGoogleAuth: CAPPlugin, CAPBridgedPlugin {
    let identifier = "LumoraGoogleAuth"
    let jsName = "LumoraGoogleAuth"
    let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "signIn", returnType: CAPPluginReturnPromise)]

    private var signingIn = false

    @objc func signIn(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let clientID = Bundle.main.object(forInfoDictionaryKey: "GIDClientID") as? String,
                  clientID.hasSuffix(".apps.googleusercontent.com") else {
                call.reject("Google sign-in is not configured for this iOS build. You can sign in with email.",
                            "NATIVE_GOOGLE_CONFIGURATION")
                return
            }
            guard !self.signingIn, let presenter = self.bridge?.viewController else {
                call.reject("Google sign-in is unavailable. Please try again.", "NATIVE_GOOGLE_UNAVAILABLE")
                return
            }
            self.signingIn = true
            GIDSignIn.sharedInstance.signIn(withPresenting: presenter) { result, error in
                self.signingIn = false
                if let error {
                    let sdkError = error as NSError
                    if sdkError.domain == "com.google.GIDSignIn", sdkError.code == -2 {
                        call.reject("This build could not open the iOS Keychain for Google sign-in. Sign in with email or try a newer build.",
                                    "NATIVE_GOOGLE_KEYCHAIN")
                        return
                    }
                    call.reject(error.localizedDescription, "NATIVE_GOOGLE_FAILED")
                    return
                }
                guard let user = result?.user, let idToken = user.idToken?.tokenString else {
                    call.reject("Google did not return a sign-in credential. Please try again.", "NATIVE_GOOGLE_FAILED")
                    return
                }
                let accessToken = user.accessToken.tokenString
                // The existing Firebase JS session remains the source of truth for Lumora.
                GIDSignIn.sharedInstance.signOut()
                call.resolve(["idToken": idToken, "accessToken": accessToken])
            }
        }
    }
}

@objc(LumoraStudyStore)
final class LumoraStudyStore: CAPPlugin, CAPBridgedPlugin {
    let identifier = "LumoraStudyStore"
    let jsName = "LumoraStudyStore"
    let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "access", returnType: CAPPluginReturnPromise)]
    private let queue = DispatchQueue(label: "\(Bundle.main.bundleIdentifier ?? "Lumora").study-store")

    @objc func access(_ call: CAPPluginCall) {
        guard let uid = call.getString("uid"), !uid.isEmpty else {
            call.reject("Missing study account")
            return
        }
        queue.async {
            do {
                let manager = FileManager.default
                let root = try manager.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
                let key = Data(uid.utf8).map { String(format: "%02x", $0) }.joined()
                let directory = root.appendingPathComponent("LumoraStudy").appendingPathComponent(key)
                try manager.createDirectory(at: directory, withIntermediateDirectories: true)
                if call.getString("action") == "clear" {
                    try manager.removeItem(at: directory)
                } else if call.getString("action") == "list" {
                    let files = try manager.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil)
                    let records = try files.filter { $0.pathExtension == "json" }.map { try String(contentsOf: $0, encoding: .utf8) }
                    call.resolve(["records": records])
                    return
                } else {
                    guard let id = call.getString("id"), id.range(of: "^[A-Za-z0-9_-]{1,100}$", options: .regularExpression) != nil else {
                        call.reject("Invalid study record")
                        return
                    }
                    let file = directory.appendingPathComponent(id).appendingPathExtension("json")
                    if let value = call.getString("value") {
                        if (call.getBool("insertOnly") == true && manager.fileExists(atPath: file.path)) ||
                            (call.getBool("updateOnly") == true && !manager.fileExists(atPath: file.path)) {
                            call.resolve()
                            return
                        }
                        try Data(value.utf8).write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
                    } else if manager.fileExists(atPath: file.path) {
                        try manager.removeItem(at: file)
                    }
                }
                call.resolve()
            } catch { call.reject("Could not access saved study data", nil, error) }
        }
    }
}
