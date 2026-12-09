import AuthenticationServices
import Capacitor
import CryptoKit
import Security
import UIKit

@objc(LumoraAppleAuth)
final class LumoraAppleAuth: CAPPlugin, CAPBridgedPlugin {
    let identifier = "LumoraAppleAuth"
    let jsName = "LumoraAppleAuth"
    let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "signIn", returnType: CAPPluginReturnPromise)]

    private var authorization: AppleAuthorization?

    @objc func signIn(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.authorization == nil, let window = self.bridge?.viewController?.viewIfLoaded?.window else {
                call.reject("Apple sign-in is unavailable. Please try again.", "NATIVE_APPLE_UNAVAILABLE")
                return
            }

            var bytes = [UInt8](repeating: 0, count: 32)
            let randomStatus = bytes.withUnsafeMutableBytes { buffer in
                guard let base = buffer.baseAddress else { return errSecParam }
                return SecRandomCopyBytes(kSecRandomDefault, buffer.count, base)
            }
            guard randomStatus == errSecSuccess else {
                call.reject("Could not start Apple sign-in. Please try again.", "NATIVE_APPLE_FAILED")
                return
            }
            let nonce = bytes.map { String(format: "%02x", $0) }.joined()
            let flow = AppleAuthorization(window: window, nonce: nonce) { [weak self] result in
                self?.authorization = nil
                switch result {
                case .success(let data):
                    call.resolve(data)
                case .failure(let error):
                    call.reject(error.localizedDescription, "NATIVE_APPLE_FAILED")
                }
            }
            self.authorization = flow
            flow.start()
        }
    }
}

private final class AppleAuthorization: NSObject, ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
    private let window: UIWindow
    private let nonce: String
    private let completion: (Result<[String: Any], Error>) -> Void
    private var controller: ASAuthorizationController?

    init(window: UIWindow, nonce: String, completion: @escaping (Result<[String: Any], Error>) -> Void) {
        self.window = window
        self.nonce = nonce
        self.completion = completion
        super.init()
    }

    func start() {
        let request = ASAuthorizationAppleIDProvider().createRequest()
        request.requestedScopes = [.email]
        request.nonce = SHA256.hash(data: Data(nonce.utf8)).map { String(format: "%02x", $0) }.joined()
        let controller = ASAuthorizationController(authorizationRequests: [request])
        controller.delegate = self
        controller.presentationContextProvider = self
        self.controller = controller
        controller.performRequests()
    }

    func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor { window }

    func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        guard let credential = authorization.credential as? ASAuthorizationAppleIDCredential,
              let token = credential.identityToken.flatMap({ String(data: $0, encoding: .utf8) }) else {
            completion(.failure(ASAuthorizationError(.invalidResponse)))
            return
        }
        var data: [String: Any] = ["idToken": token, "rawNonce": nonce]
        if let code = credential.authorizationCode.flatMap({ String(data: $0, encoding: .utf8) }) {
            data["authorizationCode"] = code
        }
        completion(.success(data))
    }

    func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        completion(.failure(error))
    }
}
