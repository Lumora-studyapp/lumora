package com.lumora.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(LumoraBuildInfo.class);
        registerPlugin(LumoraTimerActivity.class);
        super.onCreate(savedInstanceState);
    }
}
