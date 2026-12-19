package com.lumora.app;

import android.content.Intent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.lang.ref.WeakReference;
import org.json.JSONException;

@CapacitorPlugin(name = "LumoraTimerActivity")
public final class LumoraTimerActivity extends Plugin {
    private static WeakReference<LumoraTimerActivity> active = new WeakReference<>(null);

    @Override
    public void load() {
        active = new WeakReference<>(this);
        open(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        open(intent);
    }

    private void open(Intent intent) {
        if (intent == null || !StudyTimerNotification.ACTION_OPEN.equals(intent.getAction())) return;
        JSObject data = new JSObject().put("sessionId", intent.getStringExtra("sessionId"));
        notifyListeners("timerOpen", data, true);
        intent.setAction(Intent.ACTION_MAIN);
    }

    static void signalAction() {
        LumoraTimerActivity plugin = active.get();
        if (plugin != null) plugin.notifyListeners("timerAction", new JSObject());
    }

    @PluginMethod
    public void scope(PluginCall call) {
        StudyTimerNotification.scope(getContext(), call.getString("owner", ""));
        call.resolve();
    }

    @PluginMethod
    public void read(PluginCall call) {
        try {
            call.resolve(new JSObject().put("commands", StudyTimerNotification.read(getContext(),
                call.getString("owner", ""), call.getString("sessionId", ""), call.getBoolean("hide", false))));
        } catch (JSONException e) {
            call.reject("Could not read the saved timer", e);
        }
    }

    @PluginMethod
    public void sync(PluginCall call) {
        try {
            call.resolve(new JSObject().put("commands", StudyTimerNotification.sync(getContext(),
                call.getString("owner", ""), call.getObject("state"), call.getBoolean("visible", false))));
        } catch (JSONException e) {
            call.reject("Could not update the timer", e);
        }
    }
}
