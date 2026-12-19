package com.lumora.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;
import org.json.JSONException;

public final class StudyTimerReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        try {
            if (StudyTimerNotification.ACTION_REFRESH.equals(intent.getAction())) {
                StudyTimerNotification.refresh(context, intent.getStringExtra("token"));
            } else if (StudyTimerNotification.ACTION_CONTROL.equals(intent.getAction()) &&
                    StudyTimerNotification.control(context, intent)) {
                LumoraTimerActivity.signalAction();
            }
        } catch (JSONException error) {
            Log.w("LumoraTimer", "Could not read the saved timer", error);
        }
    }
}
