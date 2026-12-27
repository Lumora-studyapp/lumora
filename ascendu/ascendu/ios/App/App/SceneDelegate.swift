import UIKit
import Capacitor
import GoogleSignIn
#if DEBUG && targetEnvironment(simulator)
import Security
import WebKit
#endif

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        let controller: CAPBridgeViewController
        #if DEBUG && targetEnvironment(simulator)
        controller = ProcessInfo.processInfo.arguments.contains("--check-lumora-onboarding")
            ? OnboardingCheckViewController()
            : LumoraViewController()
        #else
        controller = LumoraViewController()
        #endif
        window?.rootViewController = controller
        window?.makeKeyAndVisible()

        for context in connectionOptions.urlContexts {
            _ = GIDSignIn.sharedInstance.handle(context.url)
        }
        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        let remaining = URLContexts.filter { !GIDSignIn.sharedInstance.handle($0.url) }
        if !remaining.isEmpty {
            SceneDelegateProxy.shared.scene(scene, openURLContexts: Set(remaining))
        }
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}


#if DEBUG && targetEnvironment(simulator)
// Used only by the Codemagic smoke test, with an explicit launch argument.
private final class OnboardingCheckViewController: LumoraViewController {
    private var checkingOnboarding = false

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        guard !checkingOnboarding, let webView else { return }
        checkingOnboarding = true

        let report = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("lumora-onboarding.txt")
        let keychainStatus = Self.checkKeychain()
        guard keychainStatus == errSecSuccess else {
            let error = "Keychain check failed (OSStatus \(keychainStatus))"
            try? error.write(to: report, atomically: true, encoding: .utf8)
            NSLog("%@", error)
            return
        }
        Task { @MainActor in
            for _ in 0..<45 {
                let status: String
                do {
                    status = try await webView.evaluateJavaScript("""
                        document.readyState !== 'loading' && typeof window.Capacitor?.nativePromise === 'function'
                            ? 'ready' : 'Waiting for the Capacitor bridge'
                        """) as? String ?? "No WebView status returned"
                } catch {
                    status = "Could not inspect the WebView: \(error.localizedDescription)"
                }
                if status == "ready" {
                    do {
                        let active = try await webView.callAsyncJavaScript(Self.checkGlass, arguments: [:], in: nil, contentWorld: .page) as? Bool
                        guard active == true else {
                            try "Native Liquid Glass plugin did not activate.".write(to: report, atomically: true, encoding: .utf8)
                            return
                        }
                    } catch {
                        try? "Native Liquid Glass check failed: \(error)".write(to: report, atomically: true, encoding: .utf8)
                        return
                    }
                }
                do {
                    try status.write(to: report, atomically: true, encoding: .utf8)
                } catch {
                    NSLog("Could not write the onboarding check: %@", error.localizedDescription)
                    return
                }
                if status == "ready" {
                    await Self.checkFirebaseAuth(in: webView)
                    return
                }
                try? await Task.sleep(nanoseconds: 1_000_000_000)
            }
        }
    }

    @MainActor
    private static func checkFirebaseAuth(in webView: WKWebView) async {
        let report = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("lumora-firebase-auth.txt")
        let environment = ProcessInfo.processInfo.environment
        guard let apiKey = environment["LUMORA_AUTH_CHECK_API_KEY"],
              let appId = environment["LUMORA_AUTH_CHECK_APP_ID"] else {
            try? "Firebase Auth check configuration unavailable".write(to: report, atomically: true, encoding: .utf8)
            return
        }

        let status: String
        do {
            status = try await webView.callAsyncJavaScript(
                Self.firebaseAuthStatus, arguments: ["apiKey": apiKey, "appId": appId], in: nil, contentWorld: .page
            ) as? String ?? "No Firebase Auth result returned"
        } catch {
            status = "The iOS WebView could not run the Firebase Auth check"
        }
        try? status.write(to: report, atomically: true, encoding: .utf8)
    }

    private static let checkGlass = """
    document.getElementById('root')?.remove();
    document.body.style.cssText = "margin:0; min-height:100vh; background:#281e3e url('/backgrounds/library-study-mobile.webp') center/cover no-repeat";
    document.body.innerHTML = '<header style="margin:64px 18px 0; color:white; font:600 22px system-ui;">Lumora</header>';
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const action = (id, title, icon, subtitle) => ({id,title,icon,subtitle});
    const model = {
        anchor:{x:innerWidth-64,y:70,width:44,height:44,headerBottom:120}, open:true,
        motionDisabled:false, plannerOverdue:false, menuLabel:'Menu', notificationCount:0,
        profile:{title:'Lumora preview',coins:12345,streak:3},
        shortcuts:[action('premium','Lumora Premium','premium','View plans')],
        sections:[{title:'Views',rows:[
            {...action('timer','Focus','focus','Timer and study session'),selected:true},
            action('leaderboard','Board','board','Leaderboard, groups and friends'),
            action('planner','Planner','planner','Tasks and deadlines'),
            action('stats','Stats','stats','Progress and history')
        ]},{title:'Personalise',rows:[
            action('customise','Customisation','customise','Character and skins'),
            action('achievements','Achievements','achievements','3/9 earned'),
            action('sessions','My Sessions','sessions','View your saved sessions')
        ]}],
        motionOptions:[{id:'device',title:'Device',selected:true},{id:'full',title:'Full',selected:false},{id:'off',title:'None',selected:false}]
    };
    const result = await window.Capacitor.nativePromise('LumoraMenu','update',{model:JSON.stringify(model)});
    return result.active === true;
    """

    private static let firebaseAuthStatus = """
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
        const url = 'https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + encodeURIComponent(apiKey);
        // Use the email sign-in endpoint without either credential. A validation
        // response confirms the WebView completed both CORS and the POST request.
        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Client-Version': 'Web/LumoraSimulatorCheck',
                'X-Firebase-gmpid': appId
            },
            body: JSON.stringify({ returnSecureToken: true }),
            signal: controller.signal
        });
        const error = (await response.json()).error;
        if (response.status === 400 && error?.message === 'MISSING_EMAIL') return 'reachable';
        const reason = error?.details?.find(detail => detail.reason)?.reason || error?.message;
        return 'HTTP ' + response.status + (/^[A-Z_]+$/.test(reason) ? ' ' + reason : '');
    } catch (error) {
        return error.name === 'AbortError' ? 'Request timed out' : 'WebView fetch failed before a readable response';
    } finally {
        clearTimeout(timeout);
    }
    """

    private static func checkKeychain() -> OSStatus {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: "\(Bundle.main.bundleIdentifier ?? "Lumora").simulator-check",
            kSecAttrAccount as String: UUID().uuidString,
        ]
        var item = query
        item[kSecValueData as String] = Data([0])
        let status = SecItemAdd(item as CFDictionary, nil)
        guard status == errSecSuccess else { return status }
        defer { SecItemDelete(query as CFDictionary) }

        var read = query
        read[kSecReturnData as String] = true
        read[kSecMatchLimit as String] = kSecMatchLimitOne
        var result: CFTypeRef?
        return SecItemCopyMatching(read as CFDictionary, &result)
    }

    private static let onboardingStatus = """
    (() => {
        const button = document.querySelector('#onboarding-next');
        if (button && !button.disabled) {
            const rect = button.getBoundingClientRect();
            const target = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
            if (rect.width > 0 && rect.height > 0 && button.contains(target)) return 'ready';
            return 'The onboarding button is mounted but is outside the viewport or covered';
        }
        if (document.querySelector('[data-lumora-auth-loading]')) return 'Waiting for Firebase Auth';
        if (document.querySelector('#lumora-startup[role="alert"]')) return 'The startup recovery screen is visible';
        if (document.querySelector('#root > *')) return 'React rendered without the onboarding button';
        return 'React has not rendered yet';
    })()
    """
}
#endif
