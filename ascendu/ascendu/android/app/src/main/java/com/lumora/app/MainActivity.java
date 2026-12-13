package com.lumora.app;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(android.os.Bundle savedInstanceState) {
        registerPlugin(LumoraAndroidGoogleAuth.class);
        super.onCreate(savedInstanceState);
    }
}
