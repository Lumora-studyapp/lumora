package com.lumora.app;

import android.Manifest;
import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.SystemClock;
import androidx.core.app.NotificationCompat;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

final class StudyTimerNotification {
    static final String ACTION_OPEN = "com.lumora.app.OPEN_STUDY_TIMER";
    static final String ACTION_CONTROL = "com.lumora.app.CONTROL_STUDY_TIMER";
    static final String ACTION_REFRESH = "com.lumora.app.REFRESH_STUDY_TIMER";
    private static final String CHANNEL = "lumora-live-study-timer";
    private static final int ID = 52790;
    private static final String STORE = "lumora_study_timer";

    private static SharedPreferences store(Context context) {
        return context.getSharedPreferences(STORE, Context.MODE_PRIVATE);
    }

    static synchronized void scope(Context context, String owner) {
        SharedPreferences store = store(context);
        if (!owner.equals(store.getString("owner", "")) || owner.isEmpty()) {
            store.edit().clear().putString("owner", owner).commit();
            cancel(context);
        }
    }

    private static JSONObject state(SharedPreferences store) throws JSONException {
        String stored = store.getString("state", null);
        return stored == null ? new JSONObject() : new JSONObject(stored);
    }

    private static JSONArray commands(SharedPreferences store) throws JSONException {
        return new JSONArray(store.getString("commands", "[]"));
    }

    static synchronized JSONArray read(Context context, String owner, String sessionId, boolean hide) throws JSONException {
        SharedPreferences store = store(context);
        if (!owner.equals(store.getString("owner", "")) || !sessionId.equals(state(store).optString("sessionId"))) {
            return new JSONArray();
        }
        if (hide) {
            store.edit().putBoolean("visible", false).commit();
            cancel(context);
        }
        return commands(store);
    }

    static synchronized JSONArray sync(Context context, String owner, JSONObject next, boolean visible) throws JSONException {
        SharedPreferences store = store(context);
        if (!owner.equals(store.getString("owner", ""))) return new JSONArray();
        if (next == null) {
            store.edit().remove("state").remove("commands").remove("token").remove("visible").commit();
            cancel(context);
            return new JSONArray();
        }
        JSONObject previous = state(store);
        JSONArray unprocessed = new JSONArray();
        if (next.optString("sessionId").equals(previous.optString("sessionId"))) {
            JSONArray pending = commands(store);
            for (int i = 0; i < pending.length(); i++) {
                JSONObject command = pending.getJSONObject(i);
                if (command.getLong("sequence") > next.optLong("applied")) unprocessed.put(command);
            }
            if (unprocessed.length() > 0) return unprocessed;
            if (previous.toString().equals(next.toString()) && visible == store.getBoolean("visible", false)) {
                if (!visible || next.optLong("expiresAt") <= System.currentTimeMillis()) cancel(context);
                else {
                    // A denied permission or an OS dismissal may have removed the notification.
                    boolean showing = java.util.Arrays.stream(context.getSystemService(NotificationManager.class)
                        .getActiveNotifications()).anyMatch(notification -> notification.getId() == ID);
                    if (!showing) present(context, next, store.getString("token", ""));
                }
                return unprocessed;
            }
        }
        String token = UUID.randomUUID().toString();
        if (!store.edit().putString("state", next.toString()).putString("token", token)
                .putString("commands", "[]").putBoolean("visible", visible).commit()) return new JSONArray();
        if (visible) present(context, next, token);
        else cancel(context);
        return unprocessed;
    }

    static synchronized boolean control(Context context, Intent intent) throws JSONException {
        SharedPreferences store = store(context);
        JSONObject clock = state(store);
        String token = store.getString("token", "");
        String action = intent.getStringExtra("command");
        long now = System.currentTimeMillis();
        boolean paused = clock.optBoolean("paused");
        if (token.isEmpty() || !token.equals(intent.getStringExtra("token")) ||
                !clock.optString("sessionId").equals(intent.getStringExtra("sessionId")) ||
                !store.getBoolean("visible", false) || clock.optBoolean("awaitingNext") ||
                now >= clock.optLong("expiresAt") || (!paused && now >= clock.optLong("controlsUntil")) ||
                !(paused ? "resume" : "pause").equals(action)) return false;
        JSONArray pending = commands(store);
        long sequence = pending.length() > 0 ? pending.getJSONObject(pending.length() - 1).getLong("sequence") :
            clock.optLong("applied");
        if (pending.length() >= 128) return false;
        pending.put(new JSONObject().put("action", action).put("at", now)
            .put("sessionId", clock.getString("sessionId")).put("sequence", sequence + 1));
        if (paused) {
            long start = now - clock.getLong("elapsedMs");
            clock.put("startAt", start);
            long deadline = clock.optLong("totalMs") > 0 ? start + clock.getLong("totalMs") : 0;
            clock.put("deadline", deadline == 0 ? JSONObject.NULL : deadline);
            boolean pomodoro = "plan".equals(clock.optString("mode")) || "phase".equals(clock.optString("mode"));
            clock.put("controlsUntil", pomodoro && deadline > 0 ? Math.min(deadline, clock.getLong("expiresAt")) :
                clock.getLong("expiresAt"));
        } else {
            clock.put("elapsedMs", Math.max(0, now - clock.getLong("startAt")));
            clock.put("startAt", JSONObject.NULL).put("deadline", JSONObject.NULL);
        }
        clock.put("paused", !paused);
        String nextToken = UUID.randomUUID().toString();
        if (!store.edit().putString("state", clock.toString()).putString("commands", pending.toString())
                .putString("token", nextToken).commit()) return false;
        present(context, clock, nextToken);
        return true;
    }

    static synchronized void refresh(Context context, String token) throws JSONException {
        SharedPreferences store = store(context);
        if (token != null && token.equals(store.getString("token", "")) && store.getBoolean("visible", false)) {
            present(context, state(store), token);
        }
    }

    private static PendingIntent nextRefresh(Context context, String token) {
        return PendingIntent.getBroadcast(context, ID + 1,
            new Intent(context, StudyTimerReceiver.class).setAction(ACTION_REFRESH).putExtra("token", token),
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static void cancel(Context context) {
        context.getSystemService(AlarmManager.class).cancel(nextRefresh(context, ""));
        context.getSystemService(NotificationManager.class).cancel(ID);
    }

    private static void present(Context context, JSONObject clock, String token) {
        long now = System.currentTimeMillis();
        long remaining = clock.optLong("expiresAt") - now;
        if (remaining <= 0) {
            cancel(context);
            return;
        }
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (!manager.areNotificationsEnabled() || (Build.VERSION.SDK_INT >= 33 &&
                context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)) return;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = new NotificationChannel(CHANNEL, "Live study timer", NotificationManager.IMPORTANCE_LOW);
            channel.setSound(null, null);
            manager.createNotificationChannel(channel);
        }
        PendingIntent open = PendingIntent.getActivity(context, ID, new Intent(context, MainActivity.class)
            .setAction(ACTION_OPEN).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra("sessionId", clock.optString("sessionId")), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        boolean paused = clock.optBoolean("paused");
        boolean waiting = clock.optBoolean("awaitingNext");
        long start = clock.optLong("startAt", now);
        long deadline = clock.optLong("deadline");
        long elapsed = paused ? clock.optLong("elapsedMs") : Math.max(0, now - start);
        long total = clock.optLong("totalMs");
        boolean deadlinePassed = !paused && deadline > 0 && deadline <= now;
        boolean overtime = deadlinePassed && "countdown".equals(clock.optString("mode"));
        boolean elapsedPomodoro = deadlinePassed && !overtime;
        String phase = waiting ? "Ready for the next round" : paused ? "Paused · " + clock.optString("phase") : clock.optString("phase");
        if (clock.optInt("rounds") > 0) phase += " · Round " + clock.optInt("round") + "/" + clock.optInt("rounds");
        if ("plan".equals(clock.optString("mode"))) phase = "Full plan · " + phase;
        if (overtime) phase = "Goal reached · Overtime";
        if (elapsedPomodoro) phase = "Timer elapsed · Open Lumora";
        if (paused || waiting || elapsedPomodoro) {
            long milliseconds = total > 0 ? Math.max(0, total - elapsed) : elapsed;
            long seconds = milliseconds / 1000;
            phase += String.format(java.util.Locale.getDefault(), " · %d:%02d", seconds / 60, seconds % 60);
        }
        // The native alarm changes status at a deadline or removes an expired display.
        // While waiting for delivery in Doze the countdown cannot run into negative time.
        long refreshIn = !paused && deadline > now ? Math.min(remaining, deadline - now) : remaining;
        context.getSystemService(AlarmManager.class).setAndAllowWhileIdle(
            AlarmManager.ELAPSED_REALTIME_WAKEUP, SystemClock.elapsedRealtime() + refreshIn, nextRefresh(context, token));
        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_live_study_timer).setContentTitle(clock.optString("subject", "Study")).setContentText(phase)
            .setContentIntent(open).setOngoing(true).setOnlyAlertOnce(true).setSilent(true)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC).setPriority(NotificationCompat.PRIORITY_LOW)
            .setCategory(NotificationCompat.CATEGORY_STATUS).setTimeoutAfter(refreshIn);
        if (total > 0) builder.setProgress(100, (int)Math.min(100, elapsed * 100 / total), false);
        if (!paused && !waiting && !elapsedPomodoro) {
            builder.setShowWhen(true).setUsesChronometer(true)
                .setWhen(deadline > now ? deadline : deadline > 0 ? deadline : start)
                .setChronometerCountDown(deadline > now);
        }
        if (!waiting && (paused || now < clock.optLong("controlsUntil"))) {
            Intent action = new Intent(context, StudyTimerReceiver.class).setAction(ACTION_CONTROL)
                .setData(android.net.Uri.parse("lumora-timer:" + token)).putExtra("token", token)
                .putExtra("sessionId", clock.optString("sessionId")).putExtra("command", paused ? "resume" : "pause");
            builder.addAction(0, paused ? "Resume" : "Pause", PendingIntent.getBroadcast(context, ID, action,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        }
        builder.addAction(0, "Open Lumora", open);
        try { manager.notify(ID, builder.build()); }
        catch (SecurityException ignored) { /* Permission can change while the app is running. */ }
    }
}
