package io.github.edo9300.edopro;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.graphics.Color;
import android.graphics.Rect;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.util.DisplayMetrics;
import android.util.Log;
import android.view.Gravity;
import android.view.Surface;
import android.view.View;
import android.view.WindowManager;
import android.view.WindowMetrics;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import androidx.core.content.FileProvider;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.ServerSocket;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

public class GoatLobbyActivity extends Activity implements SensorEventListener {
    private static final String TAG = "GoatLobby";
    private static final String EXPECTED_DATA_VERSION = "goat_pro_v11";
    private static final String EXPECTED_WINDBOT_VERSION = "wb_native_v" + BuildConfig.VERSION_CODE;
    private static final int REQ_DUEL = 1001;
    private static final int REQ_REPLAY = 1002;
    private static final int REQ_UNKNOWN_SOURCES = 1003;

    private File goatDir;
    private File savesDir;
    private File decksDir;
    private File replaysDir;
    private WebView webView;
    private LinearLayout loadingOverlay;
    private TextView loadingText;
    private GoatUpdater updater;
    private File pendingInstallApk;

    private SensorManager sensorManager;
    private Sensor activeGyroSensor;
    private boolean gyroEnabled = false;
    private boolean gyroRegistered = false;
    private boolean hasGyroBaseline = false;
    private float basePitch = 0f;
    private float baseRoll = 0f;
    private float smoothGyroX = 0f;
    private float smoothGyroY = 0f;
    private long lastGyroEmitMs = 0L;
    private final float[] gyroRotMatrix = new float[9];
    private final float[] gyroRemapMatrix = new float[9];
    private final float[] gyroOrient = new float[3];

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        makeFullScreen();

        goatDir = new File(getFilesDir(), "GoatPro");
        savesDir = new File(goatDir, "saves");
        decksDir = new File(savesDir, "decks");
        replaysDir = new File(savesDir, "replays");
        goatDir.mkdirs();
        savesDir.mkdirs();
        decksDir.mkdirs();
        replaysDir.mkdirs();
        updater = new GoatUpdater(this);

        sensorManager = (SensorManager) getSystemService(SENSOR_SERVICE);
        if (sensorManager != null) {
            activeGyroSensor = sensorManager.getDefaultSensor(Sensor.TYPE_GAME_ROTATION_VECTOR);
            if (activeGyroSensor == null) {
                activeGyroSensor = sensorManager.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR);
            }
            if (activeGyroSensor == null) {
                activeGyroSensor = sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
            }
        }

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#0B0908"));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#0B0908"));
        configureWebView();
        root.addView(webView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));

        loadingOverlay = new LinearLayout(this);
        loadingOverlay.setOrientation(LinearLayout.VERTICAL);
        loadingOverlay.setGravity(Gravity.CENTER);
        loadingOverlay.setBackgroundColor(Color.parseColor("#0B0908"));

        ProgressBar pb = new ProgressBar(this);
        loadingOverlay.addView(pb);

        loadingText = new TextView(this);
        loadingText.setTextColor(Color.parseColor("#F4CF6A"));
        loadingText.setTextSize(16f);
        loadingText.setPadding(24, 24, 24, 24);
        loadingText.setGravity(Gravity.CENTER);
        loadingText.setText("Initializing Classic Goat Pro...");
        loadingOverlay.addView(loadingText);

        root.addView(loadingOverlay, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));

        setContentView(root);
        prepareAssetsThenLoad();
    }

    @Override
    protected void onResume() {
        super.onResume();
        makeFullScreen();
        if (gyroEnabled) {
            startGyroListening();
        }
        if (pendingInstallApk != null && pendingInstallApk.exists() && updater != null && updater.canInstallPackages()) {
            File apk = pendingInstallApk;
            pendingInstallApk = null;
            launchApkInstaller(apk);
        }
    }

    @Override
    protected void onPause() {
        stopGyroListening();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        stopGyroListening();
        super.onDestroy();
    }

    private void startGyroListening() {
        if (!gyroEnabled || sensorManager == null || activeGyroSensor == null || gyroRegistered) return;
        hasGyroBaseline = false;
        smoothGyroX = 0f;
        smoothGyroY = 0f;
        lastGyroEmitMs = 0L;
        gyroRegistered = sensorManager.registerListener(this, activeGyroSensor, SensorManager.SENSOR_DELAY_GAME);
    }

    private void stopGyroListening() {
        if (sensorManager != null && gyroRegistered) {
            sensorManager.unregisterListener(this);
        }
        gyroRegistered = false;
        hasGyroBaseline = false;
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {
        // Not needed
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onSensorChanged(SensorEvent event) {
        if (!gyroEnabled || event == null || event.sensor == null) return;
        int rotation = getWindowManager().getDefaultDisplay().getRotation();
        float pitch;
        float roll;

        int stype = event.sensor.getType();
        if (stype == Sensor.TYPE_GAME_ROTATION_VECTOR || stype == Sensor.TYPE_ROTATION_VECTOR) {
            SensorManager.getRotationMatrixFromVector(gyroRotMatrix, event.values);
            int axisX = SensorManager.AXIS_X;
            int axisY = SensorManager.AXIS_Y;
            if (rotation == Surface.ROTATION_90) {
                axisX = SensorManager.AXIS_Y;
                axisY = SensorManager.AXIS_MINUS_X;
            } else if (rotation == Surface.ROTATION_270) {
                axisX = SensorManager.AXIS_MINUS_Y;
                axisY = SensorManager.AXIS_X;
            } else if (rotation == Surface.ROTATION_180) {
                axisX = SensorManager.AXIS_MINUS_X;
                axisY = SensorManager.AXIS_MINUS_Y;
            }
            SensorManager.remapCoordinateSystem(gyroRotMatrix, axisX, axisY, gyroRemapMatrix);
            SensorManager.getOrientation(gyroRemapMatrix, gyroOrient);
            pitch = gyroOrient[1];
            roll = gyroOrient[2];
        } else {
            float ax = event.values[0];
            float ay = event.values[1];
            float az = event.values[2];
            float rx = ax;
            float ry = ay;
            if (rotation == Surface.ROTATION_90) {
                rx = -ay;
                ry = ax;
            } else if (rotation == Surface.ROTATION_270) {
                rx = ay;
                ry = -ax;
            } else if (rotation == Surface.ROTATION_180) {
                rx = -ax;
                ry = -ay;
            }
            roll = (float) Math.atan2(rx, Math.sqrt(ry * ry + az * az));
            pitch = (float) Math.atan2(ry, Math.sqrt(rx * rx + az * az));
        }

        if (!hasGyroBaseline) {
            basePitch = pitch;
            baseRoll = roll;
            hasGyroBaseline = true;
        } else {
            // Very gentle drift recenter so comfortable hand posture stays centered
            basePitch += (pitch - basePitch) * 0.008f;
            baseRoll += (roll - baseRoll) * 0.008f;
        }

        float maxTiltRad = 0.61f; // ~35 degrees
        float nx = Math.max(-1f, Math.min(1f, (roll - baseRoll) / maxTiltRad));
        float ny = Math.max(-1f, Math.min(1f, (pitch - basePitch) / maxTiltRad));

        smoothGyroX += (nx - smoothGyroX) * 0.22f;
        smoothGyroY += (ny - smoothGyroY) * 0.22f;

        long now = System.currentTimeMillis();
        if (now - lastGyroEmitMs < 30L) return;
        lastGyroEmitMs = now;

        final String js = String.format(Locale.US, "window.__onGoatGyro && window.__onGoatGyro(%.4f,%.4f);", smoothGyroX, smoothGyroY);
        webView.evaluateJavascript(js, null);
    }

    @SuppressWarnings("deprecation")
    private void makeFullScreen() {
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
        );
    }

    @SuppressLint({"SetJavaScriptEnabled", "JavascriptInterface"})
    private void configureWebView() {
        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setAllowFileAccess(true);
        ws.setAllowFileAccessFromFileURLs(true);
        ws.setAllowUniversalAccessFromFileURLs(true);
        ws.setMediaPlaybackRequiresUserGesture(false);
        ws.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);

        webView.setWebChromeClient(new WebChromeClient());
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri != null && "goat".equalsIgnoreCase(uri.getScheme())) {
                    return serveGoatScheme(uri);
                }
                return super.shouldInterceptRequest(view, request);
            }
        });
        AndroidGoatBridge bridge = new AndroidGoatBridge();
        webView.addJavascriptInterface(bridge, "AndroidGoatBridge");
        if (BuildConfig.DEBUG) {
            // Debug APK: chrome://inspect + adb bridge (tools/goat_debug.py).
            WebView.setWebContentsDebuggingEnabled(true);
            new GoatDebugBridge(this, webView, bridge::launchDuel).start();
        }
    }

    private WebResourceResponse serveGoatScheme(Uri uri) {
        try {
            String host = uri.getHost();
            String path = uri.getPath();
            if (host == null || path == null) return null;
            String cleanRel = URLDecoder.decode(path, "UTF-8").replaceFirst("^/+", "");
            if (cleanRel.contains("..")) return null;

            File base;
            switch (host) {
                case "pics":
                    base = new File(goatDir, "pics");
                    break;
                case "characters":
                    base = new File(goatDir, "assets/characters");
                    break;
                case "mats":
                    base = new File(goatDir, "assets/mats");
                    break;
                case "packs":
                    base = new File(goatDir, "assets/packs");
                    break;
                case "audio":
                    base = new File(goatDir, "assets/audio");
                    break;
                default:
                    return null;
            }
            File target = new File(base, cleanRel);
            if (!target.exists() || !target.isFile()) return null;

            String lower = cleanRel.toLowerCase();
            String mime = "application/octet-stream";
            if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) mime = "image/jpeg";
            else if (lower.endsWith(".png")) mime = "image/png";
            else if (lower.endsWith(".wav")) mime = "audio/wav";
            else if (lower.endsWith(".mp3")) mime = "audio/mpeg";
            else if (lower.endsWith(".ogg")) mime = "audio/ogg";

            Map<String, String> headers = new HashMap<>();
            headers.put("Access-Control-Allow-Origin", "*");
            return new WebResourceResponse(mime, null, 200, "OK", headers, new BufferedInputStream(new FileInputStream(target)));
        } catch (Exception e) {
            Log.e(TAG, "Error serving " + uri, e);
            return null;
        }
    }

    private void prepareAssetsThenLoad() {
        new Thread(() -> {
            try {
                File verFile = new File(goatDir, "version.txt");
                File apkCodeFile = new File(goatDir, "apk_version_code.txt");
                String curVer = verFile.exists() ? readFileUtf8(verFile).trim() : "";
                String curApkCode = apkCodeFile.exists() ? readFileUtf8(apkCodeFile).trim() : "";
                String expectedApkCode = String.valueOf(BuildConfig.VERSION_CODE);
                if (BuildConfig.DEBUG) {
                    // Debug APK: every reinstall re-extracts goat_data.zip (scripts change often).
                    expectedApkCode += "-" + getPackageManager().getPackageInfo(getPackageName(), 0).lastUpdateTime;
                }
                if (!EXPECTED_DATA_VERSION.equals(curVer) || !expectedApkCode.equals(curApkCode)) {
                    runOnUiThread(() -> loadingText.setText("Extracting Classic Goat Assets..."));
                    extractAssetZip("goat_data.zip", goatDir);
                    deleteRecursive(new File(goatDir, "lobby_patch"));
                    writeFileUtf8(apkCodeFile, expectedApkCode + "\n");
                    writeFileUtf8(new File(goatDir, "content_version.txt"), BuildConfig.CONTENT_VERSION + "\n");
                    writeFileUtf8(new File(goatDir, "content_version_name.txt"), BuildConfig.VERSION_NAME + "\n");
                }

                File wbRt = new File(goatDir, "windbot_rt");
                File wbVerFile = new File(wbRt, "wb_version.txt");
                File wbDll = new File(wbRt, "WindBotAndroid.dll");
                String curWbVer = wbVerFile.exists() ? readFileUtf8(wbVerFile).trim() : "";
                String expectedWbVer = EXPECTED_WINDBOT_VERSION;
                if (BuildConfig.DEBUG) {
                    // Debug APK: every reinstall re-extracts the WindBot runtime (bot code changes often).
                    expectedWbVer += "-" + getPackageManager().getPackageInfo(getPackageName(), 0).lastUpdateTime;
                }
                if (!wbDll.exists() || !expectedWbVer.equals(curWbVer)) {
                    runOnUiThread(() -> loadingText.setText("Preparing Duel AI Runtime..."));
                    deleteRecursive(wbRt);
                    String abi = detectTargetAbi();
                    Log.i(TAG, "Extracting windbot_" + abi + ".zip");
                    extractAssetZip("windbot_" + abi + ".zip", wbRt);
                    GoatWindBotRunner.ensureNativeLinks(GoatLobbyActivity.this, wbRt);
                    writeFileUtf8(wbVerFile, expectedWbVer + "\n");
                } else {
                    GoatWindBotRunner.ensureNativeLinks(GoatLobbyActivity.this, wbRt);
                }
                syncDisplayScaleConfig();

                runOnUiThread(() -> {
                    loadingOverlay.setVisibility(View.GONE);
                    loadLobbyUrl();
                });
            } catch (Exception e) {
                Log.e(TAG, "Failed extracting assets", e);
                runOnUiThread(() -> loadingText.setText("Asset error: " + e.getMessage()));
            }
        }, "AssetExtractorThread").start();
    }

    @SuppressWarnings("deprecation")
    private int[] getRealLandscapePixels() {
        int w = 1280;
        int h = 720;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowMetrics wm = getWindowManager().getCurrentWindowMetrics();
            Rect b = wm.getBounds();
            w = b.width();
            h = b.height();
        } else {
            DisplayMetrics dm = new DisplayMetrics();
            getWindowManager().getDefaultDisplay().getRealMetrics(dm);
            w = dm.widthPixels;
            h = dm.heightPixels;
        }
        return new int[]{Math.max(w, h), Math.min(w, h)};
    }

    private void syncDisplayScaleConfig() {
        try {
            int[] px = getRealLandscapePixels();
            float wRatio = px[0] / 1024.0f;
            float hRatio = px[1] / 640.0f;
            float idealScale = Math.min(hRatio * 1.22f, wRatio * 1.04f);
            idealScale = Math.max(1.25f, Math.min(3.20f, idealScale));
            String dpiLine = String.format(Locale.US, "dpi_scale = %.6f", idealScale);
            String fontLine = "textfont = fonts/text_vi.ttf 16";

            File primaryConf = new File(goatDir, "config/system.conf");
            upsertSystemConf(primaryConf, dpiLine, fontLine);

            File overrideConf = new File(getFilesDir(), "system.conf");
            if (overrideConf.exists()) {
                upsertSystemConf(overrideConf, dpiLine, fontLine);
            }
            Log.i(TAG, "Display scale sync: " + px[0] + "x" + px[1] + " -> " + dpiLine + ", " + fontLine);
        } catch (Exception e) {
            Log.w(TAG, "syncDisplayScaleConfig failed", e);
        }
    }

    private static void upsertSystemConf(File confFile, String dpiLine, String fontLine) throws IOException {
        List<String> lines = new ArrayList<>();
        if (confFile.exists()) {
            String raw = readFileUtf8(confFile).replace("\r\n", "\n");
            lines.addAll(Arrays.asList(raw.split("\n", -1)));
        }
        boolean foundDpi = false;
        boolean foundFont = false;
        for (int i = 0; i < lines.size(); i++) {
            String trimmed = lines.get(i).trim();
            if (trimmed.startsWith("dpi_scale")) {
                lines.set(i, dpiLine);
                foundDpi = true;
            } else if (trimmed.startsWith("textfont")) {
                lines.set(i, fontLine);
                foundFont = true;
            }
        }
        if (!foundDpi) lines.add(dpiLine);
        if (!foundFont) lines.add(fontLine);

        StringBuilder out = new StringBuilder();
        for (int i = 0; i < lines.size(); i++) {
            if (i == lines.size() - 1 && lines.get(i).isEmpty()) continue;
            out.append(lines.get(i)).append('\n');
        }
        writeFileUtf8(confFile, out.toString());
    }

    private String detectTargetAbi() {
        String libDir = getApplicationInfo().nativeLibraryDir;
        if (libDir != null) {
            if (libDir.contains("x86_64") || libDir.endsWith("/x86")) return "x86_64";
            if (libDir.contains("arm64")) return "arm64-v8a";
        }
        String[] abis = Build.SUPPORTED_ABIS;
        if (abis != null) {
            for (String a : abis) {
                if ("x86_64".equals(a) || "x86".equals(a)) return "x86_64";
                if ("arm64-v8a".equals(a)) return "arm64-v8a";
            }
        }
        String arch = System.getProperty("os.arch", "");
        if (arch != null && (arch.contains("86") || arch.contains("amd64"))) return "x86_64";
        return "arm64-v8a";
    }

    private static void deleteRecursive(File f) {
        if (f == null || !f.exists()) return;
        if (f.isDirectory()) {
            File[] children = f.listFiles();
            if (children != null) {
                for (File c : children) deleteRecursive(c);
            }
        }
        f.delete();
    }

    private void extractAssetZip(String assetName, File destDir) throws IOException {
        destDir.mkdirs();
        byte[] buf = new byte[65536];
        try (InputStream is = getAssets().open(assetName);
             ZipInputStream zis = new ZipInputStream(new BufferedInputStream(is))) {
            ZipEntry entry;
            while ((entry = zis.getNextEntry()) != null) {
                File out = new File(destDir, entry.getName());
                if (!out.getCanonicalPath().startsWith(destDir.getCanonicalPath())) {
                    throw new IOException("Zip traversal: " + entry.getName());
                }
                if (entry.isDirectory()) {
                    out.mkdirs();
                } else {
                    File parent = out.getParentFile();
                    if (parent != null) parent.mkdirs();
                    try (FileOutputStream fos = new FileOutputStream(out)) {
                        int n;
                        while ((n = zis.read(buf)) > 0) {
                            fos.write(buf, 0, n);
                        }
                    }
                }
                zis.closeEntry();
            }
        }
    }

    private static String readFileUtf8(File f) throws IOException {
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        try (FileInputStream fis = new FileInputStream(f)) {
            int n;
            while ((n = fis.read(buf)) > 0) bos.write(buf, 0, n);
        }
        return new String(bos.toByteArray(), StandardCharsets.UTF_8);
    }

    /** Last `maxLines` lines of a text file (the whole file when shorter); "" when it does not exist. */
    private static String tailOfFile(File f, int maxLines) {
        try {
            if (!f.exists()) return "";
            String[] lines = readFileUtf8(f).split("\r?\n");
            int from = Math.max(0, lines.length - maxLines);
            StringBuilder sb = new StringBuilder();
            for (int i = from; i < lines.length; i++) sb.append(lines[i]).append('\n');
            return sb.toString();
        } catch (Exception e) {
            return "(cannot read " + f.getName() + ": " + e.getMessage() + ")\n";
        }
    }

    private String buildDebugLog() {
        StringBuilder sb = new StringBuilder();
        sb.append("Goat Pro log  ").append(new java.util.Date()).append('\n');
        sb.append("Model=").append(Build.MANUFACTURER).append(' ').append(Build.MODEL)
                .append(" SDK=").append(Build.VERSION.SDK_INT).append('\n');
        try {
            sb.append("Version=").append(updater.getInstalledInfo(goatDir)).append('\n');
        } catch (Exception ignored) {}
        android.app.ActivityManager am = (android.app.ActivityManager) getSystemService(ACTIVITY_SERVICE);
        if (am != null) {
            android.app.ActivityManager.MemoryInfo mi = new android.app.ActivityManager.MemoryInfo();
            am.getMemoryInfo(mi);
            sb.append("RAM free=").append(mi.availMem / (1024 * 1024)).append("MB of ").append(mi.totalMem / (1024 * 1024))
                    .append("MB lowMemory=").append(mi.lowMemory).append('\n');
        }
        String[][] parts = {
                {"windbot_last.log (latest WindBot run; look at the last lines and [exit=...])", "windbot_last.log", "300"},
                {"windbot_prev.log (WindBot run before that)", "windbot_prev.log", "120"},
                {"WindBot/crash.log (WindBot caught an error)", "WindBot/crash.log", "80"},
                {"error.log (engine / Lua)", "error.log", "120"},
        };
        for (String[] part : parts) {
            String body = tailOfFile(new File(goatDir, part[1]), Integer.parseInt(part[2]));
            sb.append("\n===== ").append(part[0]).append(" =====\n");
            sb.append(body.isEmpty() ? "(none)\n" : body);
        }
        String out = sb.toString();
        return out.length() > 200000 ? out.substring(out.length() - 200000) : out;
    }

    private static void writeFileUtf8(File f, String content) throws IOException {
        File parent = f.getParentFile();
        if (parent != null) parent.mkdirs();
        try (FileOutputStream fos = new FileOutputStream(f)) {
            fos.write(content.getBytes(StandardCharsets.UTF_8));
        }
    }

    private static int findFreePort(int preferred) {
        try (ServerSocket ss = new ServerSocket(preferred)) {
            return ss.getLocalPort();
        } catch (IOException e) {
            try (ServerSocket ss = new ServerSocket(0)) {
                return ss.getLocalPort();
            } catch (IOException ex) {
                return 17911;
            }
        }
    }

    private File resolveBotDeckFile(String rel) {
        File f1 = new File(new File(goatDir, "data"), rel);
        if (f1.exists()) return f1;
        File f2 = new File(new File(goatDir, "data/bot_decks"), new File(rel).getName());
        if (f2.exists()) return f2;
        return new File(new File(goatDir, "WindBot/Decks"), new File(rel).getName());
    }

    static final int JOURNEY_VARIANT_BASE = 1900000000;
    static final int JOURNEY_RULE_BASE = 1950000000;

    /**
     * Journey duel files (docs/journey/DESIGN.md §4, §6), rebuilt for every duel:
     * journey/bot.ydk, journey/run.cdb (one row per variant, copied from cards_{lang}.cdb with
     * id = variant code, alias = original code, stat mods applied, modifier lines appended to the text)
     * and journey/script/c{code}.lua calling Journey.Variant.
     *
     * Payload: variants [{code, base, mods: [[id, value], ...], lines: [<U+E000 + rarity tier><effect text>, ...]}],
     * botDeckIds {main: [...], extra: [...]}. The page assigns the codes (1900000001, ...) and
     * uses them in mainIds/extraIds and botDeckIds.
     *
     * Environment buffs (docs/journey/ENVIRONMENT_PLAN.md): playerRules / botRules
     * [{code, env, value, name, text, data?}] each become a rule card (a row of run.cdb plus a script
     * calling JourneyEnv.Rule) that the duel keeps outside the field for that side. data is a list of
     * integers passed on to the rule's script (Legacy/Blessing: hidden variant codes of the mods they give).
     */
    private void prepareJourneyDuel(JSONObject p, String lang, File dir, File botYdk) throws Exception {
        deleteRecursive(dir);
        File scriptDir = new File(dir, "script");
        if (!scriptDir.mkdirs()) throw new IOException("cannot create " + scriptDir);

        JSONObject bot = p.optJSONObject("botDeckIds");
        StringBuilder ydk = new StringBuilder("#created by Goat Pro Journey\r\n#main\r\n");
        JSONArray botMain = bot != null ? bot.optJSONArray("main") : null;
        if (botMain != null) for (int i = 0; i < botMain.length(); i++) ydk.append(botMain.getInt(i)).append("\r\n");
        ydk.append("#extra\r\n");
        JSONArray botExtra = bot != null ? bot.optJSONArray("extra") : null;
        if (botExtra != null) for (int i = 0; i < botExtra.length(); i++) ydk.append(botExtra.getInt(i)).append("\r\n");
        ydk.append("!side\r\n");
        writeFileUtf8(botYdk, ydk.toString());

        File srcDb = new File(goatDir, "cards_" + lang + ".cdb");
        File runDb = new File(dir, "run.cdb");
        JSONArray variants = p.optJSONArray("variants");
        SQLiteDatabase db = SQLiteDatabase.openDatabase(runDb.getAbsolutePath(), null,
                SQLiteDatabase.CREATE_IF_NECESSARY | SQLiteDatabase.NO_LOCALIZED_COLLATORS);
        try {
            db.execSQL("ATTACH DATABASE ? AS src", new Object[]{srcDb.getAbsolutePath()});
            try (Cursor c = db.rawQuery("SELECT sql FROM src.sqlite_master WHERE type='table' AND name IN ('datas','texts')", null)) {
                while (c.moveToNext()) db.execSQL(c.getString(0));
            }
            db.beginTransaction();
            try {
                for (int i = 0; variants != null && i < variants.length(); i++) {
                    JSONObject v = variants.getJSONObject(i);
                    int code = v.getInt("code");
                    int base = v.getInt("base");
                    if (code <= JOURNEY_VARIANT_BASE || base <= 0 || base >= JOURNEY_VARIANT_BASE)
                        throw new IllegalArgumentException("bad variant " + v);
                    String[] codeArgs = {String.valueOf(code)};
                    Object[] move = {code, base, base};
                    db.execSQL("INSERT INTO main.datas SELECT * FROM src.datas WHERE id=?", new Object[]{base});
                    db.execSQL("UPDATE main.datas SET id=?, alias=? WHERE id=?", move);
                    db.execSQL("INSERT INTO main.texts SELECT * FROM src.texts WHERE id=?", new Object[]{base});
                    db.execSQL("UPDATE main.texts SET id=? WHERE id=?", new Object[]{code, base});
                    try (Cursor c = db.rawQuery("SELECT 1 FROM main.datas d JOIN main.texts t ON t.id=d.id WHERE d.id=?", codeArgs)) {
                        if (!c.moveToFirst()) throw new IllegalArgumentException("card " + base + " not in " + srcDb.getName());
                    }

                    JSONArray mods = v.optJSONArray("mods");
                    // Stat mods change the base values (DESIGN §4.2); '?' ATK/DEF (-2) stays.
                    // The lobby sends the summed changes in "stats"; without it (hand-written test
                    // payloads) the original three stat mods are applied by id.
                    JSONObject stats = v.optJSONObject("stats");
                    if (stats != null) {
                        db.execSQL("UPDATE main.datas SET atk=max(0, atk+?) WHERE id=? AND atk>=0", new Object[]{stats.optInt("atk", 0), code});
                        db.execSQL("UPDATE main.datas SET def=max(0, def+?) WHERE id=? AND def>=0", new Object[]{stats.optInt("def", 0), code});
                        // level's low byte; higher bytes hold Pendulum scales
                        db.execSQL("UPDATE main.datas SET level=(level & ~255) | min(12, max(1, (level & 255)+?)) WHERE id=?", new Object[]{stats.optInt("level", 0), code});
                    }
                    StringBuilder lua = new StringBuilder();
                    for (int m = 0; mods != null && m < mods.length(); m++) {
                        JSONArray mod = mods.getJSONArray(m);
                        String id = mod.getString(0);
                        int value = mod.optInt(1, 1);
                        if (stats != null) {
                            // already applied
                        } else if ("power".equals(id))
                            db.execSQL("UPDATE main.datas SET atk=max(0, atk+?) WHERE id=? AND atk>=0", new Object[]{value, code});
                        else if ("armor".equals(id))
                            db.execSQL("UPDATE main.datas SET def=max(0, def+?) WHERE id=? AND def>=0", new Object[]{value, code});
                        else if ("lighten".equals(id)) // level's low byte; higher bytes hold Pendulum scales
                            db.execSQL("UPDATE main.datas SET level=(level & ~255) | max(1, (level & 255)-?) WHERE id=?", new Object[]{value, code});
                        if (m > 0) lua.append(',');
                        lua.append("{").append(JSONObject.quote(id)).append(',').append(value).append('}');
                    }

                    JSONArray lines = v.optJSONArray("lines");
                    StringBuilder text = new StringBuilder();
                    for (int l = 0; lines != null && l < lines.length(); l++) text.append('\n').append(lines.getString(l));
                    if (text.length() > 0)
                        db.execSQL("UPDATE main.texts SET \"desc\"=rtrim(\"desc\")||? WHERE id=?", new Object[]{text.toString(), code});
                    // str<i> = text of mods[i-1]: journey_mods.lua uses it as the description of the
                    // modifier's own effects. The original script reads its strings from the original code.
                    for (int l = 0; lines != null && l < lines.length() && l < 16; l++)
                        // without the rarity marker the card panel reads from the text
                        db.execSQL("UPDATE main.texts SET str" + (l + 1) + "=? WHERE id=?",
                                new Object[]{lines.getString(l).replaceFirst("^[\\x{E000}-\\x{E003}]", ""), code});

                    // run.cdb's alias is the original card (picture and bot), which hides a name the
                    // card has through its own alias (A Legendary Ocean = "Umi"): Lua restores it.
                    int nameAlias = 0;
                    try (Cursor c = db.rawQuery("SELECT alias FROM src.datas WHERE id=?", new String[]{String.valueOf(base)})) {
                        if (c.moveToFirst()) nameAlias = c.getInt(0);
                    }
                    writeFileUtf8(new File(scriptDir, "c" + code + ".lua"),
                            "-- Journey variant (generated)\nlocal s,id=GetID()\nDuel.LoadScript(\"journey_mods.lua\")\n"
                                    + "Journey.Variant(s," + base + ",{" + lua + "}," + nameAlias + ")\n");
                }
                writeJourneyRules(db, scriptDir, p.optJSONArray("playerRules"));
                writeJourneyRules(db, scriptDir, p.optJSONArray("botRules"));
                db.setTransactionSuccessful();
            } finally {
                db.endTransaction();
            }
            db.execSQL("DETACH DATABASE src");
        } finally {
            db.close();
        }
        new File(dir, "run.cdb-journal").delete();
    }

    /** One rule card per environment buff: the card panel shows name and text, the script applies it. */
    private void writeJourneyRules(SQLiteDatabase db, File scriptDir, JSONArray rules) throws Exception {
        for (int i = 0; rules != null && i < rules.length(); i++) {
            JSONObject r = rules.getJSONObject(i);
            int code = r.getInt("code");
            String env = r.getString("env");
            if (code <= JOURNEY_RULE_BASE || !env.matches("[A-Za-z0-9_]{1,32}"))
                throw new IllegalArgumentException("bad rule " + r);
            db.execSQL("INSERT INTO main.datas (id,ot,alias,setcode,type,atk,def,level,race,attribute,category) "
                    + "VALUES (?,3,0,0,0,0,0,0,0,0,0)", new Object[]{code});
            // str1 names the buff where the duel asks which effect to use (extra Normal Summon).
            db.execSQL("INSERT INTO main.texts (id,name,\"desc\",str1) VALUES (?,?,?,?)",
                    new Object[]{code, r.getString("name"), r.getString("text"), r.getString("name")});
            // "data": extra numbers for the rule (Legacy/Blessing: the mods they hand out), integers only
            StringBuilder data = new StringBuilder();
            JSONArray extra = r.optJSONArray("data");
            if (extra != null) {
                data.append(",{");
                for (int k = 0; k < extra.length(); k++) data.append(k > 0 ? "," : "").append(extra.getLong(k));
                data.append('}');
            }
            writeFileUtf8(new File(scriptDir, "c" + code + ".lua"),
                    "-- Journey environment rule (generated)\nlocal s,id=GetID()\nDuel.LoadScript(\"journey_env.lua\")\n"
                            + "JourneyEnv.Rule(s,\"" + env + "\"," + r.getInt("value") + data + ")\n");
        }
    }

    /** The rule card codes of one side, for duel_launch.json. */
    private static JSONArray ruleCodes(JSONArray rules) throws Exception {
        JSONArray codes = new JSONArray();
        for (int i = 0; rules != null && i < rules.length(); i++) codes.put(rules.getJSONObject(i).getInt("code"));
        return codes;
    }

    /** Where the running duel writes its result (null after the activity was recreated). */
    private File pendingResultFile;

    /** Names the duel a slot's journey_result file belongs to. */
    private File journeyPendingFile(int slot) {
        return new File(savesDir, "journey_pending_slot" + slot + ".json");
    }

    private File journeyResultFile(int slot) {
        return new File(savesDir, "journey_result_slot" + slot + ".json");
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_DUEL) {
            String resultJson = "{\"winner\":\"surrender\",\"reason\":\"closed\",\"player_wins\":0,\"bot_wins\":0,\"player_lp\":0,\"bot_lp\":0,\"turns\":0,\"damage_dealt\":0,\"damage_taken\":0,\"max_single_hit\":0,\"replay_file\":\"\"}";
            File resFile = pendingResultFile != null ? pendingResultFile : new File(savesDir, "duel_result.json");
            if (resFile.exists()) {
                try {
                    String raw = readFileUtf8(resFile).trim();
                    if (!raw.isEmpty()) {
                        resultJson = new JSONObject(raw).toString();
                    }
                } catch (Exception e) {
                    Log.w(TAG, "Invalid duel_result.json, using fallback", e);
                }
            }
            final String quotedJson = JSONObject.quote(resultJson);
            runOnUiThread(() -> webView.evaluateJavascript(
                    "window.__onGoatDuelComplete && window.__onGoatDuelComplete(JSON.parse(" + quotedJson + "));", null));
        } else if (requestCode == REQ_REPLAY) {
            runOnUiThread(() -> webView.evaluateJavascript("window.__onGoatReplayComplete && window.__onGoatReplayComplete(true);", null));
        } else if (requestCode == REQ_UNKNOWN_SOURCES) {
            if (pendingInstallApk != null && pendingInstallApk.exists() && updater != null && updater.canInstallPackages()) {
                File apk = pendingInstallApk;
                pendingInstallApk = null;
                launchApkInstaller(apk);
            } else if (pendingInstallApk != null) {
                pendingInstallApk = null;
                emitUpdateProgressJson("{\"phase\":\"error\",\"percent\":0,\"downloaded\":0,\"total\":0,\"message\":\"Install permission was not granted.\",\"needsReload\":false}");
            }
        }
    }

    private void loadLobbyUrl() {
        try {
            File patchDir = new File(goatDir, "lobby_patch");
            File patchIndex = new File(patchDir, "index.html");
            File patchCode = new File(patchDir, "apk_version_code.txt");
            if (patchIndex.exists() && patchCode.exists()) {
                String code = readFileUtf8(patchCode).trim();
                if (String.valueOf(BuildConfig.VERSION_CODE).equals(code)) {
                    webView.loadUrl(Uri.fromFile(patchIndex).toString());
                    return;
                }
            }
        } catch (Exception e) {
            Log.w(TAG, "Falling back to bundled lobby", e);
        }
        webView.loadUrl("file:///android_asset/lobby/index.html");
    }

    private void emitUpdateProgressJson(String json) {
        String quoted = JSONObject.quote(json);
        runOnUiThread(() -> webView.evaluateJavascript(
                "window.__onGoatUpdateProgress && window.__onGoatUpdateProgress(JSON.parse(" + quoted + "));", null));
    }

    private void triggerApkInstall(File apkFile) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !getPackageManager().canRequestPackageInstalls()) {
            pendingInstallApk = apkFile;
            emitUpdateProgressJson("{\"phase\":\"permission\",\"percent\":100,\"downloaded\":0,\"total\":0,\"message\":\"Allow installing unknown apps to finish updating.\",\"needsReload\":false}");
            Intent permIntent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + getPackageName()));
            runOnUiThread(() -> startActivityForResult(permIntent, REQ_UNKNOWN_SOURCES));
            return;
        }
        launchApkInstaller(apkFile);
    }

    private void launchApkInstaller(File apkFile) {
        try {
            Uri uri = FileProvider.getUriForFile(this, BuildConfig.APPLICATION_ID + ".provider", apkFile);
            Intent install = new Intent(Intent.ACTION_VIEW);
            install.setDataAndType(uri, "application/vnd.android.package-archive");
            install.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            runOnUiThread(() -> {
                startActivity(install);
                emitUpdateProgressJson("{\"phase\":\"done\",\"percent\":100,\"downloaded\":0,\"total\":0,\"message\":\"Installer opened.\",\"needsReload\":false}");
            });
        } catch (Exception e) {
            Log.e(TAG, "launchApkInstaller failed", e);
            try {
                JSONObject err = new JSONObject();
                err.put("phase", "error");
                err.put("percent", 0);
                err.put("message", "Could not launch installer: " + e.getMessage());
                err.put("needsReload", false);
                emitUpdateProgressJson(err.toString());
            } catch (Exception ignored) {}
        }
    }

    @Override
    public void onBackPressed() {
        // Keep user cleanly inside WebView hub without accidental quit
    }

    public class AndroidGoatBridge {
        @JavascriptInterface
        public String loadStaticData() {
            try {
                JSONObject out = new JSONObject();
                out.put("catalog", new JSONObject(readFileUtf8(new File(goatDir, "data/catalog.json"))));
                out.put("packs", new JSONArray(readFileUtf8(new File(goatDir, "data/packs.json"))));
                out.put("campaign", new JSONObject(readFileUtf8(new File(goatDir, "data/campaign.json"))));
                return out.toString();
            } catch (Exception e) {
                Log.e(TAG, "loadStaticData failed", e);
                return "{}";
            }
        }

        @JavascriptInterface
        public String listProfiles() {
            JSONArray arr = new JSONArray();
            for (int s = 1; s <= 3; s++) {
                File f = new File(savesDir, "profile_" + s + ".json");
                if (f.exists()) {
                    try {
                        arr.put(new JSONObject(readFileUtf8(f)));
                    } catch (Exception e) {
                        arr.put(JSONObject.NULL);
                    }
                } else {
                    arr.put(JSONObject.NULL);
                }
            }
            return arr.toString();
        }

        @JavascriptInterface
        public boolean saveProfile(int slot, String json) {
            try {
                File target = new File(savesDir, "profile_" + slot + ".json");
                File tmp = new File(savesDir, "profile_" + slot + ".json.tmp");
                writeFileUtf8(tmp, json);
                return tmp.renameTo(target);
            } catch (Exception e) {
                Log.e(TAG, "saveProfile failed", e);
                return false;
            }
        }

        @JavascriptInterface
        public boolean deleteProfile(int slot) {
            File target = new File(savesDir, "profile_" + slot + ".json");
            return !target.exists() || target.delete();
        }

        @JavascriptInterface
        public String listCustomBgm() {
            JSONArray arr = new JSONArray();
            File bgmDir = new File(goatDir, "assets/audio/bgm");
            if (bgmDir.exists() && bgmDir.isDirectory()) {
                File[] files = bgmDir.listFiles();
                if (files != null) {
                    for (File f : files) {
                        String low = f.getName().toLowerCase();
                        if (low.endsWith(".mp3") || low.endsWith(".ogg") || low.endsWith(".wav")) {
                            arr.put("goat://audio/bgm/" + Uri.encode(f.getName()));
                        }
                    }
                }
            }
            return arr.toString();
        }

        @JavascriptInterface
        public String listReplays() {
            JSONArray arr = new JSONArray();
            File[] files = replaysDir.listFiles();
            if (files != null) {
                List<File> list = new ArrayList<>();
                for (File f : files) {
                    if (f.getName().toLowerCase().matches(".*\\.yrpx?$")) list.add(f);
                }
                Collections.sort(list, (a, b) -> Long.compare(b.lastModified(), a.lastModified()));
                for (File f : list) {
                    try {
                        JSONObject o = new JSONObject();
                        o.put("name", f.getName());
                        o.put("path", f.getAbsolutePath());
                        o.put("size", f.length());
                        o.put("mtimeMs", f.lastModified());
                        File meta = new File(f.getAbsolutePath() + ".meta.json");
                        if (meta.exists()) {
                            try {
                                JSONObject m = new JSONObject(readFileUtf8(meta));
                                o.put("opponent", m.optString("opponent", ""));
                                o.put("winner", m.optString("winner", ""));
                                o.put("turns", m.optInt("turns", 0));
                                o.put("playerLp", m.optInt("player_lp", 0));
                                o.put("botLp", m.optInt("bot_lp", 0));
                            } catch (Exception ignored) {}
                        }
                        arr.put(o);
                    } catch (Exception ignored) {}
                }
            }
            return arr.toString();
        }

        @JavascriptInterface
        public boolean deleteReplay(String fileName) {
            try {
                String clean = new File(fileName).getName();
                File f = new File(replaysDir, clean);
                File meta = new File(f.getAbsolutePath() + ".meta.json");
                if (meta.exists()) meta.delete();
                return !f.exists() || f.delete();
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean deleteAllReplays() {
            try {
                File[] files = replaysDir.listFiles();
                if (files != null) {
                    for (File f : files) {
                        f.delete();
                    }
                }
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean openFolder(String kind) {
            runOnUiThread(() -> Toast.makeText(GoatLobbyActivity.this,
                    "Stored inside: " + goatDir.getAbsolutePath() + "/" + ("bgm".equals(kind) ? "assets/audio/bgm" : "saves/replays"),
                    Toast.LENGTH_LONG).show());
            return true;
        }

        @JavascriptInterface
        public void launchDuel(String payloadJson) {
            try {
                JSONObject p = new JSONObject(payloadJson);
                int slot = p.optInt("slot", 1);
                File playerYdk = new File(decksDir, "slot" + slot + "_active.ydk");
                StringBuilder ydk = new StringBuilder("#created by Goat Pro Android\r\n#main\r\n");
                JSONArray mainIds = p.optJSONArray("mainIds");
                if (mainIds != null) for (int i = 0; i < mainIds.length(); i++) ydk.append(mainIds.getInt(i)).append("\r\n");
                ydk.append("#extra\r\n");
                JSONArray extraIds = p.optJSONArray("extraIds");
                if (extraIds != null) for (int i = 0; i < extraIds.length(); i++) ydk.append(extraIds.getInt(i)).append("\r\n");
                ydk.append("!side\r\n");
                JSONArray sideIds = p.optJSONArray("sideIds");
                if (sideIds != null) for (int i = 0; i < sideIds.length(); i++) ydk.append(sideIds.getInt(i)).append("\r\n");
                writeFileUtf8(playerYdk, ydk.toString());

                boolean journey = "journey".equals(p.optString("mode"));
                File resultOut = journey ? journeyResultFile(slot) : new File(savesDir, "duel_result.json");
                if (resultOut.exists()) resultOut.delete();
                // written after the delete, so an older duel's result can never match this duel's id
                if (journey) {
                    writeFileUtf8(journeyPendingFile(slot),
                            new JSONObject().put("duelId", p.optString("duelId")).toString());
                }
                pendingResultFile = resultOut;

                int port = findFreePort(17911);
                File matFile = new File(goatDir, "assets/mats/" + p.optString("duelMat", "classic_stone") + ".png");
                File botDeck = resolveBotDeckFile(p.optString("botDeck", "bot_decks/anzu_strict.ydk"));
                String lang = "en".equals(p.optString("language")) ? "en" : "vi";
                File journeyDir = new File(goatDir, "journey");
                if (journey) {
                    botDeck = new File(journeyDir, "bot.ydk");
                    prepareJourneyDuel(p, lang, journeyDir, botDeck);
                }

                JSONObject launchCfg = new JSONObject();
                launchCfg.put("language", lang);
                launchCfg.put("player_name", p.optString("playerName", "Duelist"));
                launchCfg.put("player_deck", playerYdk.getAbsolutePath());
                launchCfg.put("bot_name", p.optString("botName", "Opponent"));
                launchCfg.put("bot_deck", botDeck.getAbsolutePath());
                launchCfg.put("bot_ai", p.optString("botAi", "GoatControl"));
                launchCfg.put("bot_difficulty", p.optInt("botDifficulty", 1));
                launchCfg.put("match_mode", p.optBoolean("matchMode", false));
                launchCfg.put("allow_forbidden", p.optBoolean("allowForbidden", false));
                launchCfg.put("duel_mat", matFile.exists() ? matFile.getAbsolutePath() : "");
                launchCfg.put("replay_dir", replaysDir.getAbsolutePath());
                launchCfg.put("result_out", resultOut.getAbsolutePath());
                launchCfg.put("auto_save_replay", p.optBoolean("autoSaveReplay", true));
                launchCfg.put("auto_standby", p.optBoolean("autoStandby", false));
                launchCfg.put("port", port);
                // Goat Pro Journey options (absent for normal campaign duels).
                if (p.has("playerLp")) launchCfg.put("player_lp", p.optInt("playerLp", 0));
                if (p.has("botLp")) launchCfg.put("bot_lp", p.optInt("botLp", 0));
                if (p.has("playerLpCap")) launchCfg.put("player_lp_cap", p.optInt("playerLpCap", 0));
                if (p.optBoolean("noCheckDeck", false)) launchCfg.put("no_check_deck", true);
                if (p.has("extraCdb")) launchCfg.put("extra_cdb", p.optString("extraCdb", ""));
                if (p.has("extraScriptDir")) launchCfg.put("extra_script_dir", p.optString("extraScriptDir", ""));
                if (journey) {
                    launchCfg.put("player_rule_cards", ruleCodes(p.optJSONArray("playerRules")));
                    launchCfg.put("bot_rule_cards", ruleCodes(p.optJSONArray("botRules")));
                    launchCfg.put("player_hand_bonus", p.optInt("playerHandBonus", 0));
                    launchCfg.put("bot_hand_bonus", p.optInt("botHandBonus", 0));
                    // Variants live only in this duel's run.cdb, so a replay could not be watched later.
                    launchCfg.put("no_check_deck", true);
                    launchCfg.put("auto_save_replay", false);
                    launchCfg.put("extra_cdb", new File(journeyDir, "run.cdb").getAbsolutePath());
                    launchCfg.put("extra_script_dir", new File(journeyDir, "script").getAbsolutePath() + "/");
                }
                if (BuildConfig.DEBUG) {
                    // Debug APK: adb debug bridge inside the duel (gframe/goat_debug.h).
                    File debugDir = new File(goatDir, "debug");
                    debugDir.mkdirs();
                    launchCfg.put("debug_bridge", true);
                    launchCfg.put("debug_dir", debugDir.getAbsolutePath());
                    if (p.has("botDeckPath")) launchCfg.put("bot_deck", p.optString("botDeckPath"));
                }

                File launchJson = new File(savesDir, "duel_launch.json");
                writeFileUtf8(launchJson, launchCfg.toString(2));
                syncDisplayScaleConfig();

                Intent intent = new Intent(GoatLobbyActivity.this, EpNativeActivity.class);
                intent.putExtra("ARGUMENTS", new String[]{
                        "-C", goatDir.getAbsolutePath() + "/",
                        "--campaign-launch", launchJson.getAbsolutePath()
                });
                intent.putExtra("USE_WINDBOT", true);
                intent.putExtra("SCOPED_STORAGE_DIR", "");
                runOnUiThread(() -> startActivityForResult(intent, REQ_DUEL));
            } catch (Exception e) {
                Log.e(TAG, "launchDuel failed", e);
                runOnUiThread(() -> webView.evaluateJavascript("window.__onGoatDuelComplete && window.__onGoatDuelComplete({\"winner\":\"surrender\"});", null));
            }
        }

        /**
         * The result of Journey duel `duelId`, or "" when that duel never finished. Used when
         * the system killed the lobby while the duel ran, so onActivityResult reached no page.
         */
        @JavascriptInterface
        public String journeyDuelResult(int slot, String duelId) {
            try {
                File pending = journeyPendingFile(slot);
                File result = journeyResultFile(slot);
                if (duelId == null || duelId.isEmpty() || !pending.exists() || !result.exists()) return "";
                if (!duelId.equals(new JSONObject(readFileUtf8(pending)).optString("duelId"))) return "";
                return new JSONObject(readFileUtf8(result).trim()).toString();
            } catch (Exception e) {
                Log.w(TAG, "journeyDuelResult failed", e);
                return "";
            }
        }

        @JavascriptInterface
        public void playReplay(String payloadJson) {
            try {
                JSONObject p = new JSONObject(payloadJson);
                String file = new File(p.optString("file", "")).getName();
                String lang = "en".equals(p.optString("language")) ? "en" : "vi";
                File full = new File(replaysDir, file);
                if (!full.exists()) {
                    runOnUiThread(() -> webView.evaluateJavascript("window.__onGoatReplayComplete && window.__onGoatReplayComplete(false);", null));
                    return;
                }
                syncDisplayScaleConfig();
                Intent intent = new Intent(GoatLobbyActivity.this, EpNativeActivity.class);
                intent.putExtra("ARGUMENTS", new String[]{
                        "-C", goatDir.getAbsolutePath() + "/",
                        "--replay", full.getAbsolutePath(),
                        "--lang", lang
                });
                intent.putExtra("USE_WINDBOT", false);
                intent.putExtra("SCOPED_STORAGE_DIR", "");
                runOnUiThread(() -> startActivityForResult(intent, REQ_REPLAY));
            } catch (Exception e) {
                Log.e(TAG, "playReplay failed", e);
                runOnUiThread(() -> webView.evaluateJavascript("window.__onGoatReplayComplete && window.__onGoatReplayComplete(false);", null));
            }
        }

        /** Latest WindBot / engine logs as one text (tails only), for the Settings log viewer. */
        @JavascriptInterface
        public String getDebugLog() {
            return buildDebugLog();
        }

        /** Writes the same text to Download/GoatPro_log_<time>.txt; returns the file name or "" on failure. */
        @JavascriptInterface
        public String exportDebugLog() {
            try {
                String name = "GoatPro_log_" + new java.text.SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(new java.util.Date()) + ".txt";
                byte[] data = buildDebugLog().getBytes(StandardCharsets.UTF_8);
                if (Build.VERSION.SDK_INT >= 29) {
                    android.content.ContentValues cv = new android.content.ContentValues();
                    cv.put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME, name);
                    cv.put(android.provider.MediaStore.MediaColumns.MIME_TYPE, "text/plain");
                    cv.put(android.provider.MediaStore.MediaColumns.RELATIVE_PATH, android.os.Environment.DIRECTORY_DOWNLOADS);
                    Uri uri = getContentResolver().insert(android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                    if (uri == null) return "";
                    try (java.io.OutputStream os = getContentResolver().openOutputStream(uri)) {
                        if (os == null) return "";
                        os.write(data);
                    }
                } else {
                    File dir = android.os.Environment.getExternalStoragePublicDirectory(android.os.Environment.DIRECTORY_DOWNLOADS);
                    dir.mkdirs();
                    try (FileOutputStream os = new FileOutputStream(new File(dir, name))) {
                        os.write(data);
                    }
                }
                return name;
            } catch (Exception e) {
                Log.w(TAG, "exportDebugLog failed", e);
                return "";
            }
        }

        @JavascriptInterface
        public String getVersionInfo() {
            return updater.getInstalledInfo(goatDir).toString();
        }

        @JavascriptInterface
        public void checkForUpdate() {
            new Thread(() -> {
                JSONObject res = updater.checkForUpdate(goatDir);
                String quoted = JSONObject.quote(res.toString());
                runOnUiThread(() -> webView.evaluateJavascript(
                        "window.__onGoatUpdateCheck && window.__onGoatUpdateCheck(JSON.parse(" + quoted + "));", null));
            }, "GoatUpdateCheckThread").start();
        }

        @JavascriptInterface
        public void startUpdate(String payloadJson) {
            try {
                JSONObject p = new JSONObject(payloadJson);
                String updateType = p.optString("updateType", "apk");
                String url = p.optString("downloadUrl", "");
                String fileName = p.optString("fileName", "");
                String sha256 = p.optString("sha256", "");
                int targetContentVer = p.optInt("targetContentVersion", 0);
                String targetVerName = p.optString("targetVersionName", "");
                updater.startUpdate(goatDir, updateType, url, fileName, sha256, targetContentVer, targetVerName,
                        new GoatUpdater.ProgressCallback() {
                            @Override
                            public void onProgress(JSONObject event) {
                                emitUpdateProgressJson(event.toString());
                            }

                            @Override
                            public void onApkReady(File apkFile) {
                                triggerApkInstall(apkFile);
                            }
                        });
            } catch (Exception e) {
                Log.e(TAG, "startUpdate failed", e);
                emitUpdateProgressJson("{\"phase\":\"error\",\"percent\":0,\"downloaded\":0,\"total\":0,\"message\":\"Invalid update payload.\",\"needsReload\":false}");
            }
        }

        @JavascriptInterface
        public void cancelUpdate() {
            updater.cancelUpdate();
        }

        @JavascriptInterface
        public void reloadLobby() {
            runOnUiThread(GoatLobbyActivity.this::loadLobbyUrl);
        }

        @JavascriptInterface
        public boolean openExternalUrl(String url) {
            try {
                if (url == null || (!url.startsWith("https://") && !url.startsWith("http://"))) return false;
                Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                runOnUiThread(() -> startActivity(intent));
                return true;
            } catch (Exception e) {
                Log.e(TAG, "openExternalUrl failed", e);
                return false;
            }
        }

        @JavascriptInterface
        public void setGyroEnabled(boolean enabled) {
            runOnUiThread(() -> {
                gyroEnabled = enabled;
                if (enabled) {
                    startGyroListening();
                } else {
                    stopGyroListening();
                }
            });
        }
    }
}
