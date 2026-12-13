package com.lumora.app;

import androidx.core.content.ContextCompat;
import androidx.credentials.ClearCredentialStateRequest;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.ClearCredentialException;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;
import com.google.android.libraries.identity.googleid.GoogleIdTokenParsingException;

import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name = "LumoraAndroidGoogleAuth")
public class LumoraAndroidGoogleAuth extends Plugin {
    private final AtomicBoolean signingIn = new AtomicBoolean();

    @PluginMethod
    public void clearSession(PluginCall call) {
        CredentialManager.create(getContext()).clearCredentialStateAsync(
            new ClearCredentialStateRequest(), null, ContextCompat.getMainExecutor(getContext()),
            new CredentialManagerCallback<Void, ClearCredentialException>() {
                @Override
                public void onResult(Void result) {
                    call.resolve();
                }

                @Override
                public void onError(ClearCredentialException error) {
                    call.reject("Google sign-in state could not be reset.");
                }
            }
        );
    }

    @PluginMethod
    public void signIn(PluginCall call) {
        int clientResource = getContext().getResources().getIdentifier(
            "default_web_client_id", "string", getContext().getPackageName()
        );
        if (clientResource == 0 || getActivity() == null) {
            call.reject("Google sign-in is unavailable in this build. You can sign in with email.", "NATIVE_GOOGLE_CONFIGURATION");
            return;
        }
        if (!signingIn.compareAndSet(false, true)) {
            call.reject("A Google sign-in is already open.", "NATIVE_GOOGLE_UNAVAILABLE");
            return;
        }
        String webClientId = getContext().getString(clientResource);
        GetSignInWithGoogleOption option = new GetSignInWithGoogleOption.Builder(webClientId).build();
        GetCredentialRequest request = new GetCredentialRequest.Builder().addCredentialOption(option).build();
        CredentialManager.create(getContext()).getCredentialAsync(
            getActivity(), request, null, ContextCompat.getMainExecutor(getContext()),
            new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                @Override
                public void onResult(GetCredentialResponse result) {
                    signingIn.set(false);
                    if (result.getCredential() instanceof CustomCredential credential
                        && GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(credential.getType())) {
                        try {
                            GoogleIdTokenCredential token = GoogleIdTokenCredential.createFrom(credential.getData());
                            JSObject payload = new JSObject();
                            payload.put("idToken", token.getIdToken());
                            call.resolve(payload);
                            return;
                        } catch (GoogleIdTokenParsingException ignored) {
                            // Report a generic error without exposing provider data.
                        }
                    }
                    call.reject("Google sign-in didn’t return a credential. Try again.", "NATIVE_GOOGLE_UNAVAILABLE");
                }

                @Override
                public void onError(GetCredentialException error) {
                    signingIn.set(false);
                    if (error instanceof GetCredentialCancellationException) {
                        call.reject("Google sign-in was cancelled.", "NATIVE_GOOGLE_CANCELLED");
                    } else {
                        call.reject("Google sign-in is unavailable. Try again or sign in with email.", "NATIVE_GOOGLE_UNAVAILABLE");
                    }
                }
            }
        );
    }
}
