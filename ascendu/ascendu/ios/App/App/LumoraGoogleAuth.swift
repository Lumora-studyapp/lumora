import Capacitor
import GoogleSignIn
import UIKit

class LumoraViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(LumoraGoogleAuth())
        bridge?.registerPluginInstance(LumoraAppleAuth())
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
            guard !self.signingIn, let presenter = self.bridge?.viewController else {
                call.reject("Google sign-in is unavailable. Please try again.", "NATIVE_GOOGLE_UNAVAILABLE")
                return
            }
            self.signingIn = true
            GIDSignIn.sharedInstance.signIn(withPresenting: presenter) { result, error in
                self.signingIn = false
                if let error {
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
