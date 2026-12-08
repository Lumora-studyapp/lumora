import UIKit
import Capacitor
import GoogleSignIn
#if DEBUG && targetEnvironment(simulator)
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
        Task { @MainActor in
            for _ in 0..<45 {
                let status: String
                do {
                    status = try await webView.evaluateJavaScript(Self.onboardingStatus) as? String ?? "No WebView status returned"
                } catch {
                    status = "Could not inspect the WebView: \(error.localizedDescription)"
                }
                do {
                    try status.write(to: report, atomically: true, encoding: .utf8)
                } catch {
                    NSLog("Could not write the onboarding check: %@", error.localizedDescription)
                    return
                }
                if status == "ready" { return }
                try? await Task.sleep(nanoseconds: 1_000_000_000)
            }
        }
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
