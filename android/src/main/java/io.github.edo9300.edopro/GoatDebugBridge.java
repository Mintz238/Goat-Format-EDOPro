package io.github.edo9300.edopro;

import android.app.Activity;
import android.util.Log;
import android.webkit.WebView;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/**
 * Debug APK only: lets adb drive the lobby (React WebView) without screenshots.
 * Listens on 127.0.0.1:17991 (reach it with {@code adb forward tcp:17991 tcp:17991}).
 * One command line per connection, one JSON reply:
 * <ul>
 *   <li>{@code ping}</li>
 *   <li>{@code js <code>} evaluates JavaScript in the lobby page and returns its value</li>
 *   <li>{@code launch <payload json>} starts a duel exactly like the page's launchDuel call</li>
 * </ul>
 * The duel itself has its own bridge in the native client (port 17990, see gframe/goat_debug.h).
 */
final class GoatDebugBridge {
    static final String TAG = "GoatDebug";
    static final int PORT = 17991;

    /** The page now shown: Android may end it, then the lobby has a new one. */
    interface Page {
        WebView get();
    }

    interface Launcher {
        void launchDuel(String payloadJson);
    }

    private final Activity activity;
    private final Page webView;
    private final Launcher launcher;

    GoatDebugBridge(Activity activity, Page webView, Launcher launcher) {
        this.activity = activity;
        this.webView = webView;
        this.launcher = launcher;
    }

    void start() {
        Thread t = new Thread(this::serve, "GoatDebugBridge");
        t.setDaemon(true);
        t.start();
    }

    private void serve() {
        try (ServerSocket server = new ServerSocket(PORT, 4, InetAddress.getByName("127.0.0.1"))) {
            server.setReuseAddress(true);
            Log.i(TAG, "lobby debug bridge listening on 127.0.0.1:" + PORT);
            while (true) {
                try (Socket s = server.accept()) {
                    s.setSoTimeout(5000);
                    BufferedReader in = new BufferedReader(new InputStreamReader(s.getInputStream(), StandardCharsets.UTF_8));
                    String line = in.readLine();
                    String reply = handle(line == null ? "" : line);
                    OutputStream out = s.getOutputStream();
                    out.write((reply + "\n").getBytes(StandardCharsets.UTF_8));
                    out.flush();
                } catch (Exception e) {
                    Log.w(TAG, "lobby debug bridge request failed", e);
                }
            }
        } catch (Exception e) {
            Log.e(TAG, "lobby debug bridge stopped", e);
        }
    }

    private String handle(String line) {
        String cmd = line;
        String arg = "";
        int sp = line.indexOf(' ');
        if (sp >= 0) {
            cmd = line.substring(0, sp);
            arg = line.substring(sp + 1);
        }
        JSONObject j = new JSONObject();
        try {
            switch (cmd) {
                case "ping":
                    j.put("ok", true);
                    j.put("activity", activity.getClass().getSimpleName());
                    j.put("package", activity.getPackageName());
                    break;
                case "js": {
                    final String code = arg;
                    final String[] result = {null};
                    final CountDownLatch done = new CountDownLatch(1);
                    activity.runOnUiThread(() -> webView.get().evaluateJavascript(code, value -> {
                        result[0] = value;
                        done.countDown();
                    }));
                    if (!done.await(10, TimeUnit.SECONDS)) {
                        j.put("error", "timeout");
                    } else {
                        // evaluateJavascript already returns a JSON value ("null" when undefined).
                        return "{\"result\":" + (result[0] == null ? "null" : result[0]) + "}";
                    }
                    break;
                }
                case "launch":
                    launcher.launchDuel(arg);
                    j.put("ok", true);
                    break;
                default:
                    j.put("error", "unknown command; use ping | js <code> | launch <payload json>");
            }
        } catch (Exception e) {
            try {
                j.put("error", String.valueOf(e));
            } catch (Exception ignored) {
            }
        }
        return j.toString();
    }
}
