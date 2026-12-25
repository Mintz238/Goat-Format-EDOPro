package io.github.edo9300.edopro;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.DialogInterface;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.system.Os;
import android.util.Log;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.io.PrintWriter;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Deque;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;

public final class GoatWindBotRunner {
    private static final String TAG = "GoatWindBot";
    private static final List<String> databases = Collections.synchronizedList(new ArrayList<>());
    private static final List<Process> activeProcesses = Collections.synchronizedList(new ArrayList<>());
    private static final AtomicInteger runGeneration = new AtomicInteger(0);
    private static volatile boolean stopping = false;
    /** The "opponent is slow" box on screen: it closes by itself when the opponent does come. Main thread only. */
    private static AlertDialog slowDialog;

    private static final String[] RUNTIME_SO_NAMES = new String[]{
            "libhostfxr.so",
            "libhostpolicy.so",
            "libcoreclr.so",
            "libe_sqlite3.so",
            "libSystem.Globalization.Native.so",
            "libSystem.IO.Compression.Native.so",
            "libSystem.Native.so",
            "libSystem.Security.Cryptography.Native.OpenSsl.so"
    };

    private GoatWindBotRunner() {}

    public static void addDatabase(String path) {
        if (path == null || path.isEmpty()) return;
        synchronized (databases) {
            if (!databases.contains(path)) {
                databases.add(path);
            }
        }
    }

    public static String ensureNativeLinks(Context ctx, File wbRt) {
        if (!wbRt.exists()) {
            wbRt.mkdirs();
        }
        StringBuilder issues = new StringBuilder();
        String libDir = ctx.getApplicationInfo().nativeLibraryDir;
        if (libDir == null || libDir.isEmpty()) {
            Log.e(TAG, "nativeLibraryDir is empty");
            return "nativeLibraryDir is empty";
        }

        File legacyExe = new File(wbRt, "WindBotAndroid");
        try {
            Os.remove(legacyExe.getAbsolutePath());
        } catch (Exception ignored) {}
        if (legacyExe.exists()) {
            legacyExe.delete();
        }

        for (String name : RUNTIME_SO_NAMES) {
            File target = new File(libDir, name);
            File link = new File(wbRt, name);
            try {
                Os.remove(link.getAbsolutePath());
            } catch (Exception ignored) {}
            if (link.exists()) {
                link.delete();
            }
            if (!target.exists()) {
                String msg = "Missing " + name + " in nativeLibraryDir";
                Log.w(TAG, msg);
                if (issues.length() > 0) issues.append("; ");
                issues.append(msg);
                continue;
            }
            try {
                Os.symlink(target.getAbsolutePath(), link.getAbsolutePath());
            } catch (Exception e) {
                String msg = "symlink " + name + ": " + e.getMessage();
                Log.e(TAG, msg, e);
                if (issues.length() > 0) issues.append("; ");
                issues.append(msg);
            }
        }
        return issues.toString();
    }

    private static String captureAppLogcatTail() {
        StringBuilder sb = new StringBuilder();
        try {
            Process p = new ProcessBuilder("logcat", "-d", "-v", "tag", "-t", "25")
                    .redirectErrorStream(true)
                    .start();
            try (BufferedReader br = new BufferedReader(new InputStreamReader(p.getInputStream(), StandardCharsets.UTF_8))) {
                String line;
                while ((line = br.readLine()) != null) {
                    sb.append(line).append('\n');
                }
            }
            p.waitFor();
        } catch (Exception e) {
            sb.append("(logcat unavailable: ").append(e.getMessage()).append(")\n");
        }
        return sb.toString();
    }

    /** What went wrong in plain words; the technical text is only shown on request (for a bug report). */
    private static void showDiagnosticDialog(Context ctx, boolean slow, String title, String message) {
        Log.e(TAG, title + "\n" + message);
        new Handler(Looper.getMainLooper()).post(() -> {
            if (ctx instanceof Activity) {
                Activity act = (Activity) ctx;
                if (!act.isFinishing()) {
                    final boolean en = act instanceof EpNativeActivity && "en".equals(((EpNativeActivity) act).says("vi", "en"));
                    final int theme = android.R.style.Theme_DeviceDefault_Dialog_Alert;
                    final DialogInterface.OnClickListener leave = (d, w) -> act.finish();
                    closeSlowDialog();
                    AlertDialog shown = new AlertDialog.Builder(act, theme)
                            .setTitle(slow ? (en ? "The opponent is slow to arrive" : "Đối thủ vào bàn chậm")
                                    : (en ? "The opponent could not start" : "Đối thủ không vào được bàn"))
                            .setMessage(slow
                                    ? (en ? "The opponent is still getting ready. You can wait a little longer, or go back to the lobby and try again."
                                            : "Đối thủ vẫn đang chuẩn bị. Bạn có thể chờ thêm một lát, hoặc về sảnh rồi thử lại.")
                                    : (en ? "This duel cannot start. Go back to the lobby and try again; opening the game anew usually helps."
                                            : "Ván này không bắt đầu được. Hãy về sảnh rồi thử lại; mở lại game thường sẽ hết lỗi."))
                            .setCancelable(true)
                            .setPositiveButton(en ? "To the lobby" : "Về sảnh", leave)
                            .setNegativeButton(slow ? (en ? "Keep waiting" : "Chờ thêm") : (en ? "Close" : "Đóng"), null)
                            .setNeutralButton(en ? "Details" : "Chi tiết lỗi", (d, w) -> {
                                ScrollView sv = new ScrollView(act);
                                TextView tv = new TextView(act);
                                tv.setText(message);
                                tv.setTextSize(12f);
                                tv.setPadding(36, 24, 36, 24);
                                tv.setTextIsSelectable(true);
                                sv.addView(tv);
                                new AlertDialog.Builder(act, theme)
                                        .setTitle(title)
                                        .setView(sv)
                                        .setPositiveButton(en ? "To the lobby" : "Về sảnh", leave)
                                        .setNegativeButton(en ? "Close" : "Đóng", null)
                                        .show();
                            })
                            .show();
                    if (slow) slowDialog = shown;
                    return;
                }
            }
            Toast.makeText(ctx.getApplicationContext(), title + ": " + message, Toast.LENGTH_LONG).show();
        });
    }

    private static void closeSlowDialog() {
        AlertDialog d = slowDialog;
        slowDialog = null;
        try {
            if (d != null && d.isShowing()) d.dismiss();
        } catch (IllegalArgumentException ignored) {} // its duel is gone
    }

    private static int runSingleAttempt(
            File logFile,
            boolean appendLog,
            File wbRt,
            File launcher,
            File appDll,
            String libDir,
            File tmpDir,
            List<String> cmd,
            String monoEnvOptions,
            boolean verboseTrace,
            StringBuffer outBuf,
            AtomicBoolean botReady
    ) {
        String modeLabel = (monoEnvOptions != null && !monoEnvOptions.isEmpty()) ? monoEnvOptions : "default-jit";
        Deque<String> tailLines = new ArrayDeque<>(42);
        try {
            ProcessBuilder pb = new ProcessBuilder(cmd);
            pb.directory(wbRt);
            pb.environment().put("WINDBOT_LIB_DIR", libDir);
            pb.environment().put("WINDBOT_DOTNET_ROOT", wbRt.getAbsolutePath());
            pb.environment().put("WINDBOT_APP_DLL", appDll.getAbsolutePath());
            pb.environment().put("DOTNET_ROOT", wbRt.getAbsolutePath());
            pb.environment().put("LD_LIBRARY_PATH", libDir + ":" + wbRt.getAbsolutePath());
            pb.environment().put("TMPDIR", tmpDir.getAbsolutePath());
            pb.environment().put("HOME", wbRt.getAbsolutePath());
            if (monoEnvOptions != null && !monoEnvOptions.isEmpty()) {
                pb.environment().put("MONO_ENV_OPTIONS", monoEnvOptions);
            } else {
                pb.environment().remove("MONO_ENV_OPTIONS");
            }
            pb.environment().put("MONO_LOG_DEST", "stderr");
            pb.environment().put("MONO_LOG_MASK", "all");
            pb.environment().put("MONO_LOG_LEVEL", verboseTrace ? "debug" : "warning");
            if (verboseTrace) {
                pb.environment().put("COREHOST_TRACE", "1");
                pb.environment().put("COREHOST_TRACE_VERBOSITY", "3");
            } else {
                pb.environment().remove("COREHOST_TRACE");
                pb.environment().remove("COREHOST_TRACE_VERBOSITY");
            }
            pb.environment().put("DOTNET_EnableDiagnostics", "0");
            pb.environment().put("COMPlus_EnableDiagnostics", "0");
            pb.environment().put("DOTNET_SYSTEM_GLOBALIZATION_INVARIANT", "1");
            pb.environment().put("DOTNET_CLI_TELEMETRY_OPTOUT", "1");
            pb.environment().put("DOTNET_BUNDLE_EXTRACT_BASE_DIR", tmpDir.getAbsolutePath());
            pb.redirectErrorStream(true);

            Log.i(TAG, "Attempt (" + modeLabel + ", trace=" + verboseTrace + ") spawning " + launcher.getAbsolutePath());
            Process p = pb.start();
            activeProcesses.add(p);

            try (BufferedReader br = new BufferedReader(new InputStreamReader(p.getInputStream(), StandardCharsets.UTF_8));
                 PrintWriter logOut = new PrintWriter(new OutputStreamWriter(new FileOutputStream(logFile, appendLog), StandardCharsets.UTF_8), true)) {
                logOut.println("=== Attempt (" + modeLabel + ", trace=" + verboseTrace + ") ===");
                String line;
                while ((line = br.readLine()) != null) {
                    Log.i(TAG, line);
                    logOut.println(line);
                    if (tailLines.size() >= 40) {
                        tailLines.removeFirst();
                    }
                    tailLines.addLast(line);
                    if (line.contains("started.") || line.contains("Custom deck provided") || line.contains("Deck found")) {
                        if (!botReady.getAndSet(true)) {
                            new Handler(Looper.getMainLooper()).post(GoatWindBotRunner::closeSlowDialog);
                        }
                    }
                }
            }
            int code = p.waitFor();
            activeProcesses.remove(p);
            try (PrintWriter exitOut = new PrintWriter(new OutputStreamWriter(new FileOutputStream(logFile, true), StandardCharsets.UTF_8), true)) {
                // 137 = SIGKILL (Android killed it, usually low memory), 134 = abort, 139 = crash in native code
                exitOut.println("[exit=" + code + (stopping ? " (app stopped the bot)" : "") + " at "
                        + new java.text.SimpleDateFormat("HH:mm:ss", java.util.Locale.US).format(new java.util.Date()) + "]");
            } catch (Exception ignored) {}
            for (String tl : tailLines) {
                outBuf.append(tl).append('\n');
            }
            outBuf.append("[exit=").append(code).append("]\n");
            Log.i(TAG, "Attempt (" + modeLabel + ") exited with code " + code + " (botReady=" + botReady.get() + ")");
            return code;
        } catch (Exception e) {
            for (String tl : tailLines) {
                outBuf.append(tl).append('\n');
            }
            Log.e(TAG, "Attempt (" + modeLabel + ") failed", e);
            outBuf.append("Exception (").append(modeLabel).append("): ").append(e).append('\n');
            return -999;
        }
    }

    public static void runAndroid(Context ctx, String jsonArgs) {
        stopping = false;
        final int myGen = runGeneration.incrementAndGet();
        new Thread(() -> {
            File goatDir = new File(ctx.getFilesDir(), "GoatPro");
            File logFile = new File(goatDir, "windbot_last.log");
            try {
                // keep the run before this one: the lobby's log export shows both
                File prev = new File(goatDir, "windbot_prev.log");
                if (logFile.exists() && logFile.length() > 0) {
                    if (prev.exists()) prev.delete();
                    logFile.renameTo(prev);
                }
            } catch (Exception ignored) {}
            File wbRt = new File(goatDir, "windbot_rt");
            File assetDir = new File(goatDir, "WindBot");
            File appDll = new File(wbRt, "WindBotAndroid.dll");
            String libDir = ctx.getApplicationInfo().nativeLibraryDir;
            File launcher = new File(libDir, "libwindbot_goat.so");

            String linkIssues = ensureNativeLinks(ctx, wbRt);
            String diagHeader = "Model=" + Build.MODEL
                    + " SDK=" + Build.VERSION.SDK_INT
                    + "\nlibDir=" + libDir
                    + "\nlauncher=" + launcher.exists() + " exec=" + launcher.canExecute()
                    + " dll=" + appDll.exists()
                    + (linkIssues.isEmpty() ? "" : ("\nlinks=" + linkIssues));

            if (!launcher.exists() || !appDll.exists()) {
                Log.e(TAG, "Missing WindBot binary/dll:\n" + diagHeader);
                showDiagnosticDialog(ctx, false, "WindBot Launch Error", diagHeader);
                return;
            }
            if (!launcher.canExecute()) {
                launcher.setExecutable(true, false);
            }

            File tmpDir = new File(ctx.getCacheDir(), "wb_tmp");
            if (!tmpDir.exists()) {
                tmpDir.mkdirs();
            }

            StringBuffer outBuf = new StringBuffer();
            AtomicBoolean botReady = new AtomicBoolean(false);
            AtomicBoolean finished = new AtomicBoolean(false);
            Handler watchdogHandler = new Handler(Looper.getMainLooper());
            Runnable watchdogTask = () -> {
                if (!stopping && runGeneration.get() == myGen && !finished.get() && !botReady.get()) {
                    String logSnap = outBuf.length() > 0 ? outBuf.toString() : "(no stdout/stderr captured)";
                    String logcatTail = captureAppLogcatTail();
                    showDiagnosticDialog(ctx, true, "WindBot Startup Timeout (8s)",
                            diagHeader + "\n\nOutput:\n" + logSnap + "\n=== App Logcat ===\n" + logcatTail);
                }
            };
            watchdogHandler.postDelayed(watchdogTask, 8000);

            try {
                JSONObject j = new JSONObject(jsonArgs);
                String dbPath = new File(goatDir, "cards_en.cdb").getAbsolutePath();
                synchronized (databases) {
                    if (!databases.isEmpty()) {
                        // All registered DBs in load order (base DB, then the Journey run.cdb);
                        // WindBot's Program.InitDatas splits DbPath on '|'.
                        dbPath = String.join("|", databases);
                    }
                }

                List<String> cmd = new ArrayList<>();
                cmd.add(launcher.getAbsolutePath());
                cmd.add("HostInfo=" + j.optString("HostInfo", ""));
                cmd.add("Deck=" + j.optString("Deck", "GoatControl"));
                cmd.add("Port=" + j.optString("Port", "17911"));
                cmd.add("Version=" + j.optString("Version", "1"));
                cmd.add("Name=" + j.optString("Name", "Bot"));
                String chatVal = j.optString("Chat", "false");
                String chatFlag = ("1".equals(chatVal) || "true".equalsIgnoreCase(chatVal)) ? "true" : "false";
                cmd.add("Difficulty=" + j.optString("Difficulty", "1"));
                cmd.add("Chat=" + chatFlag);
                cmd.add("Hand=" + j.optString("Hand", "0"));
                cmd.add("Debug=true");
                cmd.add("DbPath=" + dbPath);
                cmd.add("AssetPath=" + assetDir.getAbsolutePath());
                String deckFile = j.optString("DeckFile", "");
                if (!deckFile.isEmpty()) {
                    cmd.add("DeckFile=" + deckFile);
                }

                long t0 = System.currentTimeMillis();
                outBuf.append("[Attempt 1: default-jit]\n");
                int code = runSingleAttempt(logFile, false, wbRt, launcher, appDll, libDir, tmpDir, cmd, "", false, outBuf, botReady);

                if (!stopping && runGeneration.get() == myGen && !botReady.get()) {
                    t0 = System.currentTimeMillis();
                    outBuf.append("\n[Attempt 2: --interpreter + trace]\n");
                    code = runSingleAttempt(logFile, true, wbRt, launcher, appDll, libDir, tmpDir, cmd, "--interpreter", true, outBuf, botReady);
                }

                long elapsed = System.currentTimeMillis() - t0;
                finished.set(true);
                watchdogHandler.removeCallbacks(watchdogTask);

                if (!stopping && runGeneration.get() == myGen && (!botReady.get() || (code != 0 && elapsed < 10000))) {
                    String logSnap = outBuf.length() > 0 ? outBuf.toString() : ("exit code " + code);
                    String logcatTail = captureAppLogcatTail();
                    showDiagnosticDialog(ctx, false, "WindBot AI Error (code=" + code + ")",
                            diagHeader + "\n\nOutput:\n" + logSnap + "\n=== App Logcat ===\n" + logcatTail);
                }
            } catch (Exception e) {
                finished.set(true);
                watchdogHandler.removeCallbacks(watchdogTask);
                Log.e(TAG, "Failed launching WindBot", e);
                if (!stopping && runGeneration.get() == myGen) {
                    String logcatTail = captureAppLogcatTail();
                    showDiagnosticDialog(ctx, false, "WindBot Launch Exception",
                            diagHeader + "\n\n" + e + "\n\n" + outBuf + "\n=== App Logcat ===\n" + logcatTail);
                }
            }
        }, "WindBotLauncherThread").start();
    }

    public static void stopAll() {
        stopping = true;
        runGeneration.incrementAndGet();
        synchronized (activeProcesses) {
            for (Process p : activeProcesses) {
                try {
                    p.destroyForcibly();
                } catch (Exception ignored) {}
            }
            activeProcesses.clear();
        }
    }
}
