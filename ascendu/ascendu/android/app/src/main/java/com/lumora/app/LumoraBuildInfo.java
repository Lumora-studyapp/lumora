package com.lumora.app;

import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "LumoraBuildInfo")
public class LumoraBuildInfo extends Plugin {
    @PluginMethod
    public void get(PluginCall call) {
        try {
            ApplicationInfo info = getContext().getPackageManager().getApplicationInfo(getContext().getPackageName(), PackageManager.GET_META_DATA);
            JSObject result = new JSObject();
            result.put("debug", (info.flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);
            result.put("adMobAppId", info.metaData.getString("com.google.android.gms.ads.APPLICATION_ID", ""));
            call.resolve(result);
        } catch (Exception error) {
            call.reject("Native monetization configuration unavailable", error);
        }
    }
}
