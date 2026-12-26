package io.github.edo9300.edopro;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.res.ColorStateList;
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
import android.os.SystemClock;
import android.provider.Settings;
import android.util.DisplayMetrics;
import android.util.Log;
import android.view.Gravity;
import android.view.Surface;
import android.view.View;
import android.view.WindowManager;
import android.view.WindowMetrics;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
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
    private static final String EXPECTED_WINDBOT_VERSION = "wb_native_v" + GoatUpdater.BUILD_KEY;
    private static final int REQ_DUEL = 1001;
    private static final int REQ_REPLAY = 1002;
    private static final int REQ_UNKNOWN_SOURCES = 1003;
    private static final int REQ_STORAGE = 1004;

    private File goatDir;
    private File savesDir;
    private File decksDir;
    private File replaysDir;
    private FrameLayout root;
    private WebView webView;
    /** Android ended the page's process; the page comes back when the player does (bringPageBack). */
    private boolean pageLost = false;
    private long pageLostAt = 0L;
    private boolean inFront = false;
    private LinearLayout loadingOverlay;
    private ProgressBar loadingBar;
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
        // Opened from the installer's "Open" button, the game does not count as started by its icon:
        // Home + icon then put a second lobby on top of the running duel. Drop it, the game is below.
        Intent why = getIntent();
        if (!isTaskRoot() && why != null && Intent.ACTION_MAIN.equals(why.getAction())
                && why.hasCategory(Intent.CATEGORY_LAUNCHER)) {
            finish();
            return;
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        setVolumeControlStream(android.media.AudioManager.STREAM_MUSIC);
        makeFullScreen();

        goatDir = new File(getFilesDir(), "GoatPro");
        savesDir = new File(goatDir, "saves");
        decksDir = new File(savesDir, "decks");
        replaysDir = new File(savesDir, "replays");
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

        root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#070D24"));
        try {
            addWebView();
        } catch (RuntimeException e) { // MissingWebViewPackageException: switched off, or the store is updating it right now
            Log.e(TAG, "No WebView", e);
            Toast.makeText(this, says("Android System WebView đang được cập nhật hoặc đã bị tắt. Hãy mở lại game sau ít phút.",
                    "Android System WebView is being updated or is switched off. Open the game again in a few minutes."), Toast.LENGTH_LONG).show();
            finish();
            return;
        }
        if (BuildConfig.DEBUG) {
            // Debug APK: chrome://inspect + adb bridge (tools/goat_debug.py).
            WebView.setWebContentsDebuggingEnabled(true);
            new GoatDebugBridge(this, () -> webView, this::launchDuelThroughPage).start();
        }

        loadingOverlay = new LinearLayout(this);
        loadingOverlay.setOrientation(LinearLayout.VERTICAL);
        loadingOverlay.setGravity(Gravity.CENTER);
        loadingOverlay.setBackgroundColor(Color.parseColor("#070D24"));

        loadingBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        loadingBar.setIndeterminate(true);
        loadingBar.setIndeterminateTintList(ColorStateList.valueOf(Color.parseColor("#FFDC1E")));
        loadingBar.setProgressTintList(ColorStateList.valueOf(Color.parseColor("#FFDC1E")));
        loadingBar.setProgressBackgroundTintList(ColorStateList.valueOf(Color.parseColor("#3A56C8")));
        loadingOverlay.addView(loadingBar, new LinearLayout.LayoutParams(
                (int) (240 * getResources().getDisplayMetrics().density), LinearLayout.LayoutParams.WRAP_CONTENT));

        loadingText = new TextView(this);
        loadingText.setTextColor(Color.parseColor("#FFFFFF"));
        loadingText.setTextSize(16f);
        loadingText.setPadding(24, 24, 24, 24);
        loadingText.setGravity(Gravity.CENTER);
        loadingText.setText(says("Đang mở Classic Goat Pro…", "Opening Classic Goat Pro…"));
        loadingOverlay.addView(loadingText);

        root.addView(loadingOverlay, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));

        setContentView(root);
        prepareAssetsThenLoad();
    }

    /** The page, under the loading screen. */
    private void addWebView() {
        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#070D24"));
        configureWebView();
        root.addView(webView, 0, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
    }

    /** Loads the lobby again after Android ended its process, but not over and over when it dies each time. */
    private void bringPageBack() {
        pageLost = false;
        if (loadingOverlay.getVisibility() == View.VISIBLE) return; // it was not loaded yet
        long now = SystemClock.elapsedRealtime();
        boolean again = pageLostAt != 0 && now - pageLostAt < 20000;
        pageLostAt = now;
        if (again) {
            showRetry(says("Máy đang thiếu bộ nhớ nên màn hình chính vừa bị tắt. Hãy đóng bớt ứng dụng khác rồi chạm vào đây để mở lại.",
                    "The phone is short of memory and closed the main screen. Close some other apps, then tap here to open it again."));
        } else {
            loadLobbyUrl();
        }
    }

    /** The loading screen with what went wrong on it; a tap tries again, Back puts the game away. */
    private void showRetry(String why) {
        loadingBar.setVisibility(View.GONE);
        loadingText.setText(why);
        loadingOverlay.setVisibility(View.VISIBLE);
        loadingOverlay.setOnClickListener(v -> {
            loadingOverlay.setOnClickListener(null);
            loadingOverlay.setClickable(false);
            loadingBar.setIndeterminate(true);
            loadingBar.setVisibility(View.VISIBLE);
            loadingText.setText(says("Đang mở Classic Goat Pro…", "Opening Classic Goat Pro…"));
            prepareAssetsThenLoad();
        });
    }

    @Override
    protected void onResume() {
        super.onResume();
        inFront = true;
        makeFullScreen();
        if (pageLost) bringPageBack();
        if (gyroEnabled) {
            startGyroListening();
        }
        if (pendingInstallApk != null) { // the download ended while another app was in front
            File apk = pendingInstallApk;
            pendingInstallApk = null;
            triggerApkInstall(apk);
        }
    }

    @Override
    protected void onPause() {
        inFront = false;
        stopGyroListening();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        stopGyroListening();
        if (webView != null) { // else its page (and music) lives on beside the one of the next screen
            root.removeView(webView);
            webView.destroy();
        }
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
        // the lobby is laid out for fixed canvases: the phone's own text size would push buttons off the screen
        ws.setTextZoom(100);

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

            /** Android takes the memory of the page back, mostly while a duel runs. Unanswered, the whole game ends with it. */
            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                Log.w(TAG, "The page's process has ended");
                if (view == webView) {
                    root.removeView(view);
                    addWebView();
                    pageLost = true;
                    if (inFront) bringPageBack();
                }
                view.destroy();
                return true;
            }
        });
        AndroidGoatBridge bridge = new AndroidGoatBridge();
        webView.addJavascriptInterface(bridge, "AndroidGoatBridge");
    }

    private WebResourceResponse serveGoatScheme(Uri uri) {
        try {
            String host = uri.getHost();
            String path = uri.getPath(); // decoded: once more would lose the songs named "a+b.mp3" or "100%.mp3"
            if (host == null || path == null) return null;
            String cleanRel = path.replaceFirst("^/+", "");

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
            if (!target.isFile() || !target.getCanonicalPath().startsWith(base.getCanonicalPath() + File.separator)) return null;

            String lower = cleanRel.toLowerCase();
            String mime = "application/octet-stream";
            if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) mime = "image/jpeg";
            else if (lower.endsWith(".png")) mime = "image/png";
            else if (lower.endsWith(".webp")) mime = "image/webp";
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
            synchronized (GoatUpdater.class) { // not over the one of a screen that Android has just thrown away
                prepareAssets();
            }
        }, "AssetExtractorThread").start();
    }

    private void prepareAssets() {
        try {
            goatDir.mkdirs();
            GoatUpdater.switchSaves(goatDir);
            GoatUpdater.joinSaves(goatDir);
            decksDir.mkdirs();
            replaysDir.mkdirs();

            File verFile = new File(goatDir, "version.txt");
            File apkCodeFile = new File(goatDir, "apk_version_code.txt");
            String curVer = verFile.exists() ? readFileUtf8(verFile).trim() : "";
            String curApkCode = apkCodeFile.exists() ? readFileUtf8(apkCodeFile).trim() : "";
            String expectedApkCode = GoatUpdater.BUILD_KEY;
            if (BuildConfig.DEBUG) {
                // Debug APK: every reinstall re-extracts goat_data.zip (scripts change often).
                expectedApkCode += "-" + getPackageManager().getPackageInfo(getPackageName(), 0).lastUpdateTime;
            }
            File log = new File(goatDir, "error.log"); // the engine only ever adds to it
            if (log.length() > 2_000_000) log.delete();
            if (!EXPECTED_DATA_VERSION.equals(curVer) || !expectedApkCode.equals(curApkCode)) {
                extractAssetZip("goat_data.zip", goatDir, says("Đang chuẩn bị dữ liệu cho phiên bản này", "Preparing the data of this version"));
                deleteRecursive(new File(goatDir, "lobby_patch"));
                deleteRecursive(new File(getCacheDir(), "updates")); // the APK this version came from, 200 MB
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
                deleteRecursive(wbRt);
                String abi = detectTargetAbi();
                Log.i(TAG, "Extracting windbot_" + abi + ".zip");
                extractAssetZip("windbot_" + abi + ".zip", wbRt, says("Đang chuẩn bị đối thủ", "Preparing the opponents"));
                GoatWindBotRunner.ensureNativeLinks(GoatLobbyActivity.this, wbRt);
                writeFileUtf8(wbVerFile, expectedWbVer + "\n");
            } else {
                GoatWindBotRunner.ensureNativeLinks(GoatLobbyActivity.this, wbRt);
            }
            syncDisplayScaleConfig();

            runOnUiThread(() -> {
                if (isDestroyed()) return;
                pageLost = false;
                loadingOverlay.setVisibility(View.GONE);
                loadLobbyUrl();
            });
        } catch (Exception e) {
            Log.e(TAG, "Failed extracting assets", e);
            runOnUiThread(() -> showRetry(says("Không chuẩn bị được dữ liệu. Hãy kiểm tra dung lượng trống của máy rồi chạm vào đây để thử lại.", "The data could not be prepared. Check the free space of the phone, then tap here to try again.") + "\n" + e.getMessage()));
        }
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
            idealScale = Math.max(0.90f, Math.min(3.20f, idealScale));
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

    /** A text of the loading screen in the language of the phone; the players of this game speak Vietnamese unless it says otherwise. */
    private static String says(String vi, String en) {
        return "en".equals(Locale.getDefault().getLanguage()) ? en : vi;
    }

    private void extractAssetZip(String assetName, File destDir, String what) throws IOException {
        destDir.mkdirs();
        byte[] buf = new byte[65536];
        int shown = -1;
        try (InputStream is = getAssets().open(assetName);
             ZipInputStream zis = new ZipInputStream(new BufferedInputStream(is))) {
            final int total = Math.max(1, is.available()); // of an asset: the bytes that are left
            ZipEntry entry;
            while ((entry = zis.getNextEntry()) != null) {
                final int percent = (int) Math.min(99, 100L * (total - is.available()) / total);
                if (percent != shown) {
                    shown = percent;
                    runOnUiThread(() -> {
                        loadingBar.setIndeterminate(false);
                        loadingBar.setProgress(percent);
                        loadingText.setText(what + "  " + percent + "%");
                    });
                }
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

    /**
     * The debug bridge's "launch" command: the same path as the page's own duels
     * (window.goatAPI.launchDuel -> app/src/utils/duelLaunch.ts -> startDuel below).
     */
    private void launchDuelThroughPage(String payloadJson) {
        final String quoted = JSONObject.quote(payloadJson);
        runOnUiThread(() -> webView.evaluateJavascript(
                "window.goatAPI && window.goatAPI.launchDuel(JSON.parse(" + quoted + "));", null));
    }

    /** The app data folder, or null for a path outside it (the page may only touch its own files). */
    private File insideGoatDir(String path) {
        try {
            if (path == null || path.isEmpty()) return null;
            File f = new File(path);
            String root = goatDir.getCanonicalPath();
            String c = f.getCanonicalPath();
            return (c.equals(root) || c.startsWith(root + File.separator)) ? f : null;
        } catch (IOException e) {
            return null;
        }
    }

    /** DuelHost.cdb (app/src/utils/duelLaunch.ts): runs SQL steps on a database, returns the query rows. */
    private String runCdb(String specJson) {
        SQLiteDatabase db = null;
        try {
            JSONObject spec = new JSONObject(specJson);
            File dbFile = insideGoatDir(spec.optString("db"));
            if (dbFile == null) throw new IOException("path outside the app folder");
            boolean readOnly = spec.optBoolean("readOnly", false);
            if (!readOnly && dbFile.getParentFile() != null) dbFile.getParentFile().mkdirs();
            db = SQLiteDatabase.openDatabase(dbFile.getAbsolutePath(), null,
                    (readOnly ? SQLiteDatabase.OPEN_READONLY : SQLiteDatabase.CREATE_IF_NECESSARY) | SQLiteDatabase.NO_LOCALIZED_COLLATORS,
                    // damaged: Android's own answer is to delete the file; unpack the data again at the next start instead
                    damaged -> new File(goatDir, "apk_version_code.txt").delete());
            List<String> attached = new ArrayList<>();
            JSONArray attach = spec.optJSONArray("attach");
            for (int i = 0; attach != null && i < attach.length(); i++) {
                JSONArray a = attach.getJSONArray(i);
                String alias = a.getString(0);
                File path = insideGoatDir(a.getString(1));
                if (!alias.matches("[A-Za-z0-9_]+")) throw new IllegalArgumentException("bad alias " + alias);
                if (path == null) throw new IOException("path outside the app folder");
                db.execSQL("ATTACH DATABASE ? AS " + alias, new Object[]{path.getAbsolutePath()});
                attached.add(alias);
            }
            JSONArray results = new JSONArray();
            JSONArray pre = spec.optJSONArray("pre");
            for (int i = 0; pre != null && i < pre.length(); i++) runCdbStep(db, pre.getJSONObject(i), results);
            JSONArray txn = spec.optJSONArray("txn");
            if (txn != null && txn.length() > 0) {
                db.beginTransaction();
                try {
                    for (int i = 0; i < txn.length(); i++) runCdbStep(db, txn.getJSONObject(i), results);
                    db.setTransactionSuccessful();
                } finally {
                    db.endTransaction();
                }
            }
            for (String alias : attached) db.execSQL("DETACH DATABASE " + alias);
            db.close();
            db = null;
            if (!readOnly) new File(dbFile.getAbsolutePath() + "-journal").delete();
            return new JSONObject().put("ok", true).put("results", results).toString();
        } catch (Exception e) {
            Log.w(TAG, "cdbRun failed", e);
            if (db != null) db.close();
            try {
                return new JSONObject().put("ok", false).put("error", String.valueOf(e.getMessage())).toString();
            } catch (Exception ignored) {
                return "{\"ok\":false}";
            }
        }
    }

    private static void runCdbStep(SQLiteDatabase db, JSONObject step, JSONArray results) throws Exception {
        String sql = step.getString("sql");
        JSONArray args = step.optJSONArray("args");
        if (step.optBoolean("query", false)) {
            String[] sargs = null;
            if (args != null) {
                sargs = new String[args.length()];
                for (int i = 0; i < args.length(); i++) sargs[i] = String.valueOf(args.get(i));
            }
            JSONArray rows = new JSONArray();
            try (Cursor c = db.rawQuery(sql, sargs)) {
                while (c.moveToNext()) {
                    JSONArray row = new JSONArray();
                    for (int k = 0; k < c.getColumnCount(); k++) {
                        switch (c.getType(k)) {
                            case Cursor.FIELD_TYPE_INTEGER: row.put(c.getLong(k)); break;
                            case Cursor.FIELD_TYPE_FLOAT: row.put(c.getDouble(k)); break;
                            case Cursor.FIELD_TYPE_STRING: row.put(c.getString(k)); break;
                            default: row.put(JSONObject.NULL); break;
                        }
                    }
                    rows.put(row);
                }
            }
            if (rows.length() == 0 && step.has("expectRow")) throw new IllegalArgumentException(step.getString("expectRow"));
            results.put(rows);
        } else {
            Object[] bind = new Object[args != null ? args.length() : 0];
            for (int i = 0; i < bind.length; i++) bind[i] = args.get(i);
            db.execSQL(sql, bind);
        }
    }

    /** Where the running duel writes its result (null after the activity was recreated). */
    private File pendingResultFile;

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_DUEL) {
            // app/src/utils/duelLaunch.ts reads the result (and falls back to "closed" when it is empty)
            String resultText = "";
            File resFile = pendingResultFile != null ? pendingResultFile : new File(savesDir, "duel_result.json");
            if (resFile.exists()) {
                try {
                    resultText = readFileUtf8(resFile);
                } catch (Exception e) {
                    Log.w(TAG, "Cannot read " + resFile, e);
                }
            }
            final String quoted = JSONObject.quote(resultText);
            runOnUiThread(() -> webView.evaluateJavascript(
                    "window.__onGoatDuelFinished && window.__onGoatDuelFinished(" + quoted + ");", null));
        } else if (requestCode == REQ_REPLAY) {
            runOnUiThread(() -> webView.evaluateJavascript("window.__onGoatReplayComplete && window.__onGoatReplayComplete(true);", null));
        } else if (requestCode == REQ_UNKNOWN_SOURCES) {
            File apk = pendingInstallApk;
            pendingInstallApk = null;
            if (apk != null && updater.canInstallPackages()) {
                launchApkInstaller(apk);
            } else if (apk != null) {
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
                if (GoatUpdater.BUILD_KEY.equals(code)) {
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
        runOnUiThread(() -> {
            if (!inFront) { // Android opens nothing for a game in the background: onResume comes back here
                pendingInstallApk = apkFile;
                return;
            }
            if (updater.canInstallPackages()) {
                launchApkInstaller(apkFile);
                return;
            }
            emitUpdateProgressJson("{\"phase\":\"permission\",\"percent\":100,\"downloaded\":0,\"total\":0,\"message\":\"Allow installing unknown apps to finish updating.\",\"needsReload\":false}");
            try {
                startActivityForResult(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getPackageName())), REQ_UNKNOWN_SOURCES);
                pendingInstallApk = apkFile;
            } catch (Exception e) { // a phone without that screen: the installer asks by itself
                Log.w(TAG, "No screen for unknown sources", e);
                launchApkInstaller(apkFile);
            }
        });
    }

    private void launchApkInstaller(File apkFile) {
        try {
            Uri uri = FileProvider.getUriForFile(this, BuildConfig.APPLICATION_ID + ".provider", apkFile);
            Intent install = new Intent(Intent.ACTION_VIEW);
            install.setDataAndType(uri, "application/vnd.android.package-archive");
            install.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(install);
            emitUpdateProgressJson("{\"phase\":\"done\",\"percent\":100,\"downloaded\":0,\"total\":0,\"message\":\"Installer opened.\",\"needsReload\":false}");
        } catch (Exception e) {
            Log.e(TAG, "launchApkInstaller failed", e);
            try {
                emitUpdateProgressJson(new JSONObject()
                        .put("phase", "error").put("percent", 0).put("downloaded", 0).put("total", 0)
                        .put("message", "Could not launch installer: " + e.getMessage())
                        .put("needsReload", false).toString());
            } catch (Exception ignored) {}
        }
    }

    @Override
    public void onBackPressed() {
        // the page goes one step back itself (app/src/utils/goBack.ts); from the first page a second press puts the game away
        if (loadingOverlay.getVisibility() == View.VISIBLE) {
            if (loadingOverlay.isClickable()) moveTaskToBack(true); // it waits for a tap (showRetry)
            return;
        }
        webView.evaluateJavascript("window.goatBack ? window.goatBack() : null", said -> {
            if ("\"exit\"".equals(said)) moveTaskToBack(true);
        });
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
            for (int s = 1; s <= GoatUpdater.MAX_SLOTS; s++) {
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
                if (slot < 1 || slot > GoatUpdater.MAX_SLOTS) return false;
                File target = new File(savesDir, "profile_" + slot + ".json");
                File tmp = new File(savesDir, "profile_" + slot + ".json.tmp");
                try (FileOutputStream fos = new FileOutputStream(tmp)) {
                    fos.write(json.getBytes(StandardCharsets.UTF_8));
                    fos.getFD().sync(); // else a phone that dies now may come back with an empty profile
                }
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
                    says("Nằm trong: ", "Stored inside: ") + goatDir.getAbsolutePath() + "/" + ("bgm".equals(kind) ? "assets/audio/bgm" : "saves/replays"),
                    Toast.LENGTH_LONG).show());
            return true;
        }

        // ---- Duel host primitives for app/src/utils/duelLaunch.ts (the Windows build has the same ones) ----

        @JavascriptInterface
        public String hostInfo() {
            try {
                return new JSONObject()
                        .put("platform", "android")
                        .put("goatDir", goatDir.getAbsolutePath())
                        .put("debug", BuildConfig.DEBUG)
                        .toString();
            } catch (Exception e) {
                return "{}";
            }
        }

        @JavascriptInterface
        public boolean fileExists(String path) {
            File f = insideGoatDir(path);
            return f != null && f.exists();
        }

        @JavascriptInterface
        public boolean writeTextFile(String path, String text) {
            File f = insideGoatDir(path);
            if (f == null) return false;
            try {
                writeFileUtf8(f, text == null ? "" : text);
                return true;
            } catch (Exception e) {
                Log.w(TAG, "writeTextFile failed: " + path, e);
                return false;
            }
        }

        @JavascriptInterface
        public String readTextFile(String path) {
            try {
                File f = insideGoatDir(path);
                boolean exists = f != null && f.isFile();
                return new JSONObject().put("exists", exists).put("text", exists ? readFileUtf8(f) : "").toString();
            } catch (Exception e) {
                return "{\"exists\":false,\"text\":\"\"}";
            }
        }

        @JavascriptInterface
        public boolean removePath(String path) {
            File f = insideGoatDir(path);
            if (f == null || f.equals(goatDir)) return false;
            deleteRecursive(f);
            return true;
        }

        @JavascriptInterface
        public String cdbRun(String specJson) {
            return runCdb(specJson);
        }

        /** Starts the duel engine with launchCfg; the result file's text arrives in window.__onGoatDuelFinished. */
        @JavascriptInterface
        public void startDuel(String launchCfgJson) {
            try {
                JSONObject launchCfg = new JSONObject(launchCfgJson);
                launchCfg.put("port", findFreePort(17911));
                String resultOut = launchCfg.optString("result_out", "");
                pendingResultFile = resultOut.isEmpty() ? null : new File(resultOut);

                File launchJson = new File(savesDir, "duel_launch.json");
                writeFileUtf8(launchJson, launchCfg.toString(2));
                syncDisplayScaleConfig();

                Intent intent = new Intent(GoatLobbyActivity.this, EpNativeActivity.class);
                intent.putExtra("ARGUMENTS", new String[]{
                        "-C", goatDir.getAbsolutePath() + "/",
                        "--campaign-launch", launchJson.getAbsolutePath()
                });
                intent.putExtra("USE_WINDBOT", true);
                intent.putExtra("LANG", launchCfg.optString("language", "vi"));
                intent.putExtra("SCOPED_STORAGE_DIR", "");
                runOnUiThread(() -> startActivityForResult(intent, REQ_DUEL));
            } catch (Exception e) {
                Log.e(TAG, "startDuel failed", e);
                runOnUiThread(() -> webView.evaluateJavascript("window.__onGoatDuelFinished && window.__onGoatDuelFinished(null);", null));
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
            final String storage = android.Manifest.permission.WRITE_EXTERNAL_STORAGE;
            if (Build.VERSION.SDK_INT >= 23 && Build.VERSION.SDK_INT < 29
                    && checkSelfPermission(storage) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                runOnUiThread(() -> {
                    requestPermissions(new String[]{storage}, REQ_STORAGE);
                    Toast.makeText(GoatLobbyActivity.this, says("Hãy cho phép rồi bấm lưu lần nữa.", "Allow it, then press save again."), Toast.LENGTH_LONG).show();
                });
                return "";
            }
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
            checkForUpdateIn("");
        }

        /** Newest build of an update branch ("" = the branch of this build). */
        @JavascriptInterface
        public void checkForUpdateIn(String channel) {
            new Thread(() -> {
                JSONObject res = updater.checkForUpdate(goatDir, channel);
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
                getApplicationContext().startActivity(intent); // here and not later: a phone without a browser throws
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
