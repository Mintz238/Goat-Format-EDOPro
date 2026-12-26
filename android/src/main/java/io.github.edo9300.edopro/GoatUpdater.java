package io.github.edo9300.edopro;

import android.content.Context;
import android.os.Build;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

public class GoatUpdater {
    private static final String TAG = "GoatUpdater";
    /** Update branch of this build ("main", "AI_modify"...), from version.json. */
    public static final String CHANNEL = BuildConfig.CHANNEL;
    /** Branch, build and content number: what was extracted for another build has to be extracted again (a hybrid release keeps the build number). */
    public static final String BUILD_KEY = CHANNEL + "-" + BuildConfig.APP_CODE + "." + BuildConfig.CONTENT_VERSION;
    private static final String MAIN_CHANNEL = "main";
    private static final String API_FALLBACK_URL =
            "https://api.github.com/repos/" + BuildConfig.UPDATE_REPO + "/releases/latest";
    private static final String RELEASES_PAGE_URL =
            "https://github.com/" + BuildConfig.UPDATE_REPO + "/releases";

    public interface ProgressCallback {
        void onProgress(JSONObject event);
        void onApkReady(File apkFile);
    }

    private final Context ctx;
    private final AtomicBoolean cancelled = new AtomicBoolean(false);
    private final AtomicBoolean running = new AtomicBoolean(false);

    public GoatUpdater(Context ctx) {
        this.ctx = ctx.getApplicationContext();
    }

    /**
     * Every update branch has a save of its own. The game always uses saves/; when this build belongs to another
     * branch than the present saves, they are put aside as saves_(branch) and this branch's own come back (or a new,
     * empty folder). Only renames; save_channel.txt says "from>to" meanwhile, so a crash in between is picked up here.
     */
    public static void switchSaves(File goatDir) {
        File marker = new File(goatDir, "save_channel.txt");
        try {
            String owner = marker.exists() ? readUtf8(marker).trim() : "";
            if (owner.equals(CHANNEL)) return;
            int cut = owner.indexOf('>');
            if (cut >= 0) { // a switch that did not finish
                String to = safeChannel(owner.substring(cut + 1));
                moveSaves(goatDir, safeChannel(owner.substring(0, cut)), to);
                owner = to;
            }
            owner = safeChannel(owner); // no marker: saves from before there were branches
            if (!owner.equals(CHANNEL)) {
                File aside = new File(goatDir, "saves_" + owner);
                if (aside.exists() && !aside.renameTo(new File(goatDir, "saves_" + owner + "_old" + System.currentTimeMillis()))) {
                    throw new IOException("saves_" + owner + " is in the way");
                }
                writeUtf8(marker, owner + ">" + CHANNEL + "\n");
                moveSaves(goatDir, owner, CHANNEL);
            }
            writeUtf8(marker, CHANNEL + "\n");
            Log.i(TAG, "saves: " + owner + " -> " + CHANNEL);
        } catch (IOException e) {
            // playing on would write into another branch's save
            throw new IllegalStateException("Cannot switch the save folder: " + e.getMessage(), e);
        }
    }

    /** Branches that were merged into main (channels.json "joined"): their players go on in main with their profiles. */
    private static final String[] JOINED_CHANNELS = {"AI_modify"};
    /** Three slots of main, and room for the three of a joined branch. */
    public static final int MAX_SLOTS = 6;

    /** The profiles of the joined branches come into main's saves. Call after switchSaves. */
    public static void joinSaves(File goatDir) {
        if (!MAIN_CHANNEL.equals(CHANNEL)) return;
        for (String from : JOINED_CHANNELS) {
            try {
                joinSaves(goatDir, from);
            } catch (IOException e) { // nothing is lost, the next start tries again
                Log.e(TAG, "joinSaves " + from, e);
            }
        }
    }

    private static File profileFile(File dir, int slot) {
        return new File(dir, "profile_" + slot + ".json");
    }

    private static void move(File from, File to) throws IOException {
        if (!from.renameTo(to)) throw new IOException("cannot move " + from + " to " + to);
    }

    /**
     * Moves the profiles in saves_(from) to free slots of saves/, never over one that is there. Only renames, the profile
     * itself last: after a crash the next start goes on where this one stopped. The lobby corrects the slot number inside.
     */
    private static void joinSaves(File goatDir, String from) throws IOException {
        File src = new File(goatDir, "saves_" + from);
        File dst = new File(goatDir, "saves");
        if (!src.exists()) return;
        dst.mkdirs();
        boolean left = false;
        for (int s = 1; s <= MAX_SLOTS; s++) {
            if (!profileFile(src, s).exists()) continue;
            int to = profileFile(dst, s).exists() ? 0 : s;
            for (int t = 1; to == 0 && t <= MAX_SLOTS; t++) {
                if (!profileFile(dst, t).exists()) to = t;
            }
            if (to == 0) {
                left = true;
                continue;
            }
            for (String kind : new String[]{"journey_pending_slot", "journey_result_slot"}) { // a Journey duel that was not booked yet
                File file = new File(src, kind + s + ".json");
                if (file.exists()) move(file, new File(dst, kind + to + ".json"));
            }
            move(profileFile(src, s), profileFile(dst, to));
            Log.i(TAG, "saves: profile " + s + " of " + from + " -> slot " + to);
        }
        File replays = new File(dst, "replays");
        replays.mkdirs();
        File[] list = new File(src, "replays").listFiles();
        if (list != null) {
            for (File f : list) {
                File to = new File(replays, f.getName());
                if (to.exists()) to = new File(replays, from + "_" + f.getName());
                if (!to.exists()) move(f, to);
            }
        }
        if (left) return; // no free slot: they stay here until there is one
        File done = new File(goatDir, "saves_" + from + "_joined");
        if (done.exists()) done = new File(goatDir, "saves_" + from + "_joined" + System.currentTimeMillis());
        move(src, done);
    }

    private static void moveSaves(File goatDir, String from, String to) throws IOException {
        File saves = new File(goatDir, "saves");
        File aside = new File(goatDir, "saves_" + from);
        File own = new File(goatDir, "saves_" + to);
        if (saves.exists() && !aside.exists() && !saves.renameTo(aside)) {
            throw new IOException("cannot put the saves of " + from + " aside");
        }
        if (!saves.exists() && own.exists() && !own.renameTo(saves)) {
            throw new IOException("cannot bring back the saves of " + to);
        }
    }

    /** Letters, digits, - and _ only: the name becomes part of a path and of a web address. */
    private static String safeChannel(String channel) {
        String clean = channel == null ? "" : channel.replaceAll("[^A-Za-z0-9_-]", "");
        return clean.isEmpty() ? MAIN_CHANNEL : clean;
    }

    /** The main branch is the newest full release; the others publish pre-releases and keep one fixed tag for the manifest. */
    private static String manifestUrl(String channel) {
        String releases = "https://github.com/" + BuildConfig.UPDATE_REPO + "/releases/";
        return MAIN_CHANNEL.equals(channel)
                ? releases + "latest/download/update_manifest.json"
                : releases + "download/channel-" + channel + "/update_manifest.json";
    }

    public boolean canInstallPackages() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return true;
        return ctx.getPackageManager().canRequestPackageInstalls();
    }

    public JSONObject getInstalledInfo(File goatDir) {
        JSONObject out = new JSONObject();
        try {
            int localContentVer = BuildConfig.CONTENT_VERSION;
            File cvFile = new File(goatDir, "content_version.txt");
            if (cvFile.exists()) {
                try {
                    int parsed = Integer.parseInt(readUtf8(cvFile).trim());
                    if (parsed > localContentVer) localContentVer = parsed;
                } catch (Exception ignored) {}
            }

            String displayVer = BuildConfig.VERSION_NAME;
            File cvNameFile = new File(goatDir, "content_version_name.txt");
            if (localContentVer > BuildConfig.CONTENT_VERSION && cvNameFile.exists()) {
                String n = readUtf8(cvNameFile).trim();
                if (!n.isEmpty()) displayVer = n;
            }

            out.put("platform", "android");
            out.put("repo", BuildConfig.UPDATE_REPO);
            out.put("releasesUrl", RELEASES_PAGE_URL);
            out.put("channel", CHANNEL);
            out.put("appVersionCode", BuildConfig.APP_CODE);
            out.put("appVersionName", BuildConfig.VERSION_NAME);
            out.put("contentVersion", localContentVer);
            out.put("displayVersion", displayVer);
            out.put("canInstallPackages", canInstallPackages());
        } catch (Exception e) {
            Log.e(TAG, "getInstalledInfo failed", e);
        }
        return out;
    }

    /** @param wanted branch to look at; empty = the one of this build. Any build of another branch counts as an update. */
    public JSONObject checkForUpdate(File goatDir, String wanted) {
        String channel = wanted == null || wanted.isEmpty() ? CHANNEL : safeChannel(wanted);
        boolean otherBranch = !channel.equals(CHANNEL);
        JSONObject res = new JSONObject();
        JSONObject installed = getInstalledInfo(goatDir);
        try {
            res.put("installed", installed);
            res.put("checkedAt", System.currentTimeMillis());
            res.put("channel", channel);

            JSONObject manifest = fetchRemoteManifest(channel);

            int localAppCode = installed.optInt("appVersionCode", BuildConfig.APP_CODE);
            int localContentVer = installed.optInt("contentVersion", BuildConfig.CONTENT_VERSION);

            int remoteAppCode = manifest.optInt("appVersionCode", 0);
            int remoteMinAppCode = manifest.optInt("minAppVersionCode", 0);
            int remoteContentVer = manifest.optInt("contentVersion", 0);
            String remoteVerName = manifest.optString("versionName", "");
            String releaseUrl = manifest.optString("releaseUrl", RELEASES_PAGE_URL);

            String changelogVi = "";
            String changelogEn = "";
            JSONObject ch = manifest.optJSONObject("changelog");
            if (ch != null) {
                changelogVi = ch.optString("vi", "");
                changelogEn = ch.optString("en", "");
            } else {
                changelogVi = manifest.optString("changelogVi", "");
                changelogEn = manifest.optString("changelogEn", "");
            }

            JSONObject apkObj = manifest.optJSONObject("apk");
            JSONObject patchObj = manifest.optJSONObject("patch");

            String apkUrl = apkObj != null ? apkObj.optString("url", "") : "";
            String apkName = apkObj != null ? apkObj.optString("fileName", "ClassicGoatPro-update.apk") : "";
            long apkSize = apkObj != null ? apkObj.optLong("size", 0L) : 0L;
            String apkSha = apkObj != null ? apkObj.optString("sha256", "") : "";

            String patchUrl = patchObj != null ? patchObj.optString("url", "") : "";
            String patchName = patchObj != null ? patchObj.optString("fileName", "goat_patch.zip") : "";
            long patchSize = patchObj != null ? patchObj.optLong("size", 0L) : 0L;
            String patchSha = patchObj != null ? patchObj.optString("sha256", "") : "";

            boolean updateAvailable = false;
            String updateType = "none";
            String dlUrl = "";
            String fileName = "";
            long fileSize = 0L;
            String sha256 = "";

            boolean requiresApk = otherBranch || (remoteAppCode > localAppCode) || (remoteMinAppCode > localAppCode);
            if (requiresApk && !apkUrl.isEmpty()) {
                updateAvailable = true;
                updateType = "apk";
                dlUrl = apkUrl;
                fileName = apkName;
                fileSize = apkSize;
                sha256 = apkSha;
            } else if (remoteContentVer > localContentVer && !patchUrl.isEmpty() && !requiresApk) {
                updateAvailable = true;
                updateType = "patch";
                dlUrl = patchUrl;
                fileName = patchName;
                fileSize = patchSize;
                sha256 = patchSha;
            } else if (remoteContentVer > localContentVer && !apkUrl.isEmpty()) {
                updateAvailable = true;
                updateType = "apk";
                dlUrl = apkUrl;
                fileName = apkName;
                fileSize = apkSize;
                sha256 = apkSha;
            }

            res.put("ok", true);
            res.put("remote", manifest);
            res.put("updateAvailable", updateAvailable);
            res.put("updateType", updateType);
            res.put("downloadUrl", dlUrl);
            res.put("fileName", fileName);
            res.put("fileSize", fileSize);
            res.put("sha256", sha256);
            res.put("changelogVi", changelogVi);
            res.put("changelogEn", changelogEn);
            res.put("releaseUrl", releaseUrl);
            res.put("targetContentVersion", remoteContentVer);
            res.put("targetVersionName", remoteVerName);
            return res;
        } catch (Exception e) {
            Log.e(TAG, "checkForUpdate failed", e);
            try {
                res.put("ok", false);
                res.put("error", "Could not fetch update manifest from GitHub Releases. " + e);
                res.put("updateAvailable", false);
                res.put("updateType", "none");
                for (String text : new String[]{"downloadUrl", "fileName", "sha256", "changelogVi", "changelogEn"}) res.put(text, "");
                res.put("fileSize", 0);
                res.put("releaseUrl", RELEASES_PAGE_URL);
            } catch (Exception ignored) {}
            return res;
        }
    }

    public void cancelUpdate() {
        cancelled.set(true);
    }

    public void startUpdate(
            final File goatDir,
            final String updateType,
            final String downloadUrl,
            final String fileName,
            final String expectedSha256,
            final int targetContentVersion,
            final String targetVersionName,
            final ProgressCallback cb
    ) {
        if (!running.compareAndSet(false, true)) {
            emit(cb, "error", 0, 0, 0, "An update is already in progress.", false);
            return;
        }
        cancelled.set(false);

        new Thread(() -> {
            File partFile = null;
            try {
                if (downloadUrl == null || downloadUrl.trim().isEmpty()) {
                    throw new IOException("Missing download URL");
                }
                String safeName = sanitizeFileName(fileName, "apk".equals(updateType) ? "ClassicGoatPro-update.apk" : "goat_patch.zip");
                File updatesDir = new File(ctx.getCacheDir(), "updates");
                updatesDir.mkdirs();
                cleanOldFiles(updatesDir, safeName);

                partFile = new File(updatesDir, safeName + ".part");
                File finalFile = new File(updatesDir, safeName);
                if (partFile.exists()) partFile.delete();
                final String expected = expectedSha256 == null ? "" : expectedSha256.trim();
                if (finalFile.exists()) {
                    // here from the last try: the installer was closed, or the permission screen ended the game
                    emit(cb, "verifying", 100, 0, 0, "Verifying SHA-256...", false);
                    if ("apk".equalsIgnoreCase(updateType) && expected.equalsIgnoreCase(sha256Of(finalFile))) {
                        emit(cb, "installing", 100, 0, 0, "Opening Android installer...", false);
                        cb.onApkReady(finalFile);
                        return;
                    }
                    finalFile.delete();
                }

                emit(cb, "downloading", 0, 0, 0, "Connecting...", false);

                HttpURLConnection conn = openWithRedirects(downloadUrl, 60000);
                int code = conn.getResponseCode();
                if (code < 200 || code >= 300) {
                    conn.disconnect();
                    throw new IOException("HTTP " + code + " while downloading update");
                }

                long totalBytes = conn.getContentLengthLong();
                MessageDigest digest = MessageDigest.getInstance("SHA-256");
                long downloaded = 0L;
                long lastEmit = 0L;
                byte[] buf = new byte[32768];

                try (InputStream is = new BufferedInputStream(conn.getInputStream());
                     FileOutputStream fos = new FileOutputStream(partFile)) {
                    int n;
                    while ((n = is.read(buf)) > 0) {
                        if (cancelled.get()) {
                            throw new CancelledException();
                        }
                        fos.write(buf, 0, n);
                        digest.update(buf, 0, n);
                        downloaded += n;

                        long now = System.currentTimeMillis();
                        if (now - lastEmit >= 150) {
                            int pct = totalBytes > 0 ? (int) Math.min(99, (downloaded * 100L) / totalBytes) : 0;
                            emit(cb, "downloading", pct, downloaded, totalBytes, "", false);
                            lastEmit = now;
                        }
                    }
                    fos.getFD().sync();
                } finally {
                    conn.disconnect();
                }

                if (cancelled.get()) throw new CancelledException();
                if (totalBytes > 0 && downloaded < totalBytes) {
                    throw new IOException("The connection was lost while downloading. Please try again.");
                }

                emit(cb, "verifying", 100, downloaded, totalBytes > 0 ? totalBytes : downloaded, "Verifying SHA-256...", false);
                String actualSha = bytesToHex(digest.digest());
                if (!expected.isEmpty() && !actualSha.equalsIgnoreCase(expected)) {
                    throw new IOException("SHA-256 mismatch (expected " + expected + ", got " + actualSha + ")");
                }

                if ("patch".equalsIgnoreCase(updateType)) {
                    emit(cb, "applying", 100, downloaded, totalBytes > 0 ? totalBytes : downloaded, "Applying patch...", false);
                    applyPatchZip(partFile, goatDir, targetContentVersion, targetVersionName);
                    partFile.delete();
                    emit(cb, "done", 100, downloaded, totalBytes > 0 ? totalBytes : downloaded, "Patch applied!", true);
                } else {
                    if (!partFile.renameTo(finalFile)) {
                        copyFile(partFile, finalFile);
                        partFile.delete();
                    }
                    emit(cb, "installing", 100, downloaded, totalBytes > 0 ? totalBytes : downloaded, "Opening Android installer...", false);
                    cb.onApkReady(finalFile);
                }
            } catch (CancelledException ce) {
                if (partFile != null && partFile.exists()) partFile.delete();
                emit(cb, "cancelled", 0, 0, 0, "Update cancelled.", false);
            } catch (Exception e) {
                Log.e(TAG, "startUpdate failed", e);
                if (partFile != null && partFile.exists()) partFile.delete();
                emit(cb, "error", 0, 0, 0, e.toString(), false); // the class says more than the message ("github.com")
            } finally {
                running.set(false);
            }
        }, "GoatUpdaterThread").start();
    }

    private void applyPatchZip(File zipFile, File goatDir, int targetContentVersion, String targetVersionName) throws IOException {
        File stagingLobby = new File(goatDir, "lobby_patch_staging");
        deleteRecursive(stagingLobby);
        boolean hasLobbyPatch = false;
        String goatCanon = goatDir.getCanonicalPath();
        String lobbyCanon = stagingLobby.getCanonicalPath();

        byte[] buf = new byte[65536];
        try (ZipInputStream zis = new ZipInputStream(new BufferedInputStream(new FileInputStream(zipFile)))) {
            ZipEntry entry;
            while ((entry = zis.getNextEntry()) != null) {
                if (cancelled.get()) throw new CancelledException();
                String rawName = entry.getName().replace('\\', '/').replaceFirst("^/+", "");
                if (rawName.isEmpty() || rawName.contains("..")) {
                    zis.closeEntry();
                    continue;
                }
                // Hard safety guard: never overwrite user saves or replays
                if (rawName.equals("saves") || rawName.startsWith("saves/")) {
                    zis.closeEntry();
                    continue;
                }

                if (rawName.equals("lobby") || rawName.startsWith("lobby/")) {
                    String sub = rawName.length() > 6 ? rawName.substring(6) : "";
                    if (sub.isEmpty()) {
                        if (entry.isDirectory()) stagingLobby.mkdirs();
                        zis.closeEntry();
                        continue;
                    }
                    File out = new File(stagingLobby, sub);
                    if (!out.getCanonicalPath().startsWith(lobbyCanon)) {
                        throw new IOException("Zip traversal in lobby/: " + rawName);
                    }
                    hasLobbyPatch = true;
                    if (entry.isDirectory()) {
                        out.mkdirs();
                    } else {
                        File parent = out.getParentFile();
                        if (parent != null) parent.mkdirs();
                        try (FileOutputStream fos = new FileOutputStream(out)) {
                            int n;
                            while ((n = zis.read(buf)) > 0) fos.write(buf, 0, n);
                        }
                    }
                } else {
                    File out = new File(goatDir, rawName);
                    if (!out.getCanonicalPath().startsWith(goatCanon)) {
                        throw new IOException("Zip traversal: " + rawName);
                    }
                    if (entry.isDirectory()) {
                        out.mkdirs();
                    } else {
                        File parent = out.getParentFile();
                        if (parent != null) parent.mkdirs();
                        File tmp = new File(parent, out.getName() + ".tmp");
                        try (FileOutputStream fos = new FileOutputStream(tmp)) {
                            int n;
                            while ((n = zis.read(buf)) > 0) fos.write(buf, 0, n);
                        }
                        if (out.exists()) out.delete();
                        if (!tmp.renameTo(out)) {
                            copyFile(tmp, out);
                            tmp.delete();
                        }
                    }
                }
                zis.closeEntry();
            }
        }

        if (hasLobbyPatch) {
            writeUtf8(new File(stagingLobby, "apk_version_code.txt"), BUILD_KEY + "\n");
            File activeLobbyPatch = new File(goatDir, "lobby_patch");
            deleteRecursive(activeLobbyPatch);
            if (!stagingLobby.renameTo(activeLobbyPatch)) {
                throw new IOException("Failed activating lobby_patch");
            }
        } else {
            deleteRecursive(stagingLobby);
        }

        if (targetContentVersion > 0) {
            writeUtf8(new File(goatDir, "content_version.txt"), targetContentVersion + "\n");
        }
        if (targetVersionName != null && !targetVersionName.trim().isEmpty()) {
            writeUtf8(new File(goatDir, "content_version_name.txt"), targetVersionName.trim() + "\n");
        }
    }

    private JSONObject fetchRemoteManifest(String channel) throws Exception {
        try {
            return new JSONObject(fetchTextUrl(manifestUrl(channel), 20000, false));
        } catch (Exception e) {
            Log.w(TAG, "Primary manifest fetch failed: " + e);
            if (!MAIN_CHANNEL.equals(channel)) throw e; // the API's "latest" is always the main branch
        }

        try {
            JSONObject rel = new JSONObject(fetchTextUrl(API_FALLBACK_URL, 20000, true));
            JSONArray assets = rel.optJSONArray("assets");
            String manifestAssetUrl = "";
            String apkUrl = "";
            String apkName = "";
            long apkSize = 0L;

            if (assets != null) {
                for (int i = 0; i < assets.length(); i++) {
                    JSONObject a = assets.getJSONObject(i);
                    String name = a.optString("name", "");
                    String dl = a.optString("browser_download_url", "");
                    if ("update_manifest.json".equalsIgnoreCase(name) && !dl.isEmpty()) {
                        manifestAssetUrl = dl;
                    } else if (name.toLowerCase(Locale.US).endsWith(".apk") && !dl.isEmpty()) {
                        apkUrl = dl;
                        apkName = name;
                        apkSize = a.optLong("size", 0L);
                    }
                }
            }

            if (!manifestAssetUrl.isEmpty()) {
                String mRaw = fetchTextUrl(manifestAssetUrl, 20000, false);
                if (mRaw != null && !mRaw.trim().isEmpty()) {
                    return new JSONObject(mRaw);
                }
            }

            if (!apkUrl.isEmpty()) {
                String tag = rel.optString("tag_name", "").replaceFirst("^v", "");
                JSONObject synth = new JSONObject();
                synth.put("versionName", tag.isEmpty() ? rel.optString("name", "1.0.0") : tag);
                synth.put("appVersionCode", parseTagToCode(tag));
                synth.put("minAppVersionCode", 1);
                synth.put("contentVersion", parseTagToCode(tag));
                synth.put("releaseUrl", rel.optString("html_url", RELEASES_PAGE_URL));
                JSONObject ch = new JSONObject();
                ch.put("vi", rel.optString("body", ""));
                ch.put("en", rel.optString("body", ""));
                synth.put("changelog", ch);
                JSONObject apk = new JSONObject();
                apk.put("url", apkUrl);
                apk.put("fileName", apkName);
                apk.put("size", apkSize);
                apk.put("sha256", "");
                synth.put("apk", apk);
                return synth;
            }
        } catch (Exception e) {
            Log.e(TAG, "GitHub API fallback failed", e);
            throw e;
        }
        throw new IOException("The newest release holds no game");
    }

    private static int parseTagToCode(String tag) {
        try {
            String[] parts = tag.split("\\.");
            if (parts.length == 3) {
                int maj = Integer.parseInt(parts[0].replaceAll("\\D", ""));
                int min = Integer.parseInt(parts[1].replaceAll("\\D", ""));
                int pat = Integer.parseInt(parts[2].replaceAll("\\D", ""));
                return Math.max(1, maj * 10000 + min * 100 + pat);
            }
        } catch (Exception ignored) {}
        return 1;
    }

    private String fetchTextUrl(String urlStr, int readTimeoutMs, boolean githubApi) throws IOException {
        HttpURLConnection conn = openWithRedirects(urlStr, readTimeoutMs, githubApi);
        try {
            int code = conn.getResponseCode();
            if (code < 200 || code >= 300) {
                throw new IOException("HTTP " + code + " for " + urlStr);
            }
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            try (InputStream is = new BufferedInputStream(conn.getInputStream())) {
                int n;
                while ((n = is.read(buf)) > 0) bos.write(buf, 0, n);
            }
            return new String(bos.toByteArray(), StandardCharsets.UTF_8);
        } finally {
            conn.disconnect();
        }
    }

    private HttpURLConnection openWithRedirects(String urlStr, int readTimeoutMs) throws IOException {
        return openWithRedirects(urlStr, readTimeoutMs, false);
    }

    private HttpURLConnection openWithRedirects(String urlStr, int readTimeoutMs, boolean githubApi) throws IOException {
        String current = urlStr;
        for (int hops = 0; hops < 6; hops++) {
            HttpURLConnection conn = (HttpURLConnection) new URL(current).openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(readTimeoutMs);
            conn.setRequestProperty("User-Agent", "ClassicGoatPro-Android/" + BuildConfig.VERSION_NAME);
            if (githubApi) {
                conn.setRequestProperty("Accept", "application/vnd.github+json");
            }
            int code = conn.getResponseCode();
            if (code == HttpURLConnection.HTTP_MOVED_PERM
                    || code == HttpURLConnection.HTTP_MOVED_TEMP
                    || code == HttpURLConnection.HTTP_SEE_OTHER
                    || code == 307
                    || code == 308) {
                String loc = conn.getHeaderField("Location");
                conn.disconnect();
                if (loc == null || loc.isEmpty()) {
                    throw new IOException("Redirect without Location header");
                }
                current = new URL(new URL(current), loc).toString();
                continue;
            }
            return conn;
        }
        throw new IOException("Too many redirects");
    }

    private static void emit(ProgressCallback cb, String phase, int percent, long downloaded, long total, String message, boolean needsReload) {
        try {
            JSONObject ev = new JSONObject();
            ev.put("phase", phase);
            ev.put("percent", percent);
            ev.put("downloaded", downloaded);
            ev.put("total", total);
            ev.put("message", message);
            ev.put("needsReload", needsReload);
            cb.onProgress(ev);
        } catch (Exception ignored) {}
    }

    private static String sanitizeFileName(String name, String fallback) {
        if (name == null || name.trim().isEmpty()) return fallback;
        String clean = new File(name).getName().replaceAll("[^A-Za-z0-9._-]", "_");
        return clean.isEmpty() ? fallback : clean;
    }

    private static void cleanOldFiles(File dir, String keepName) {
        File[] files = dir.listFiles();
        if (files == null) return;
        for (File f : files) {
            if (!f.getName().equals(keepName) && !f.getName().equals(keepName + ".part")) {
                deleteRecursive(f);
            }
        }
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

    private static String bytesToHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(Character.forDigit((b >> 4) & 0xF, 16));
            sb.append(Character.forDigit(b & 0xF, 16));
        }
        return sb.toString();
    }

    private static String sha256Of(File f) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        byte[] buf = new byte[65536];
        try (FileInputStream fis = new FileInputStream(f)) {
            int n;
            while ((n = fis.read(buf)) > 0) digest.update(buf, 0, n);
        }
        return bytesToHex(digest.digest());
    }

    private static void copyFile(File src, File dst) throws IOException {
        byte[] buf = new byte[65536];
        try (FileInputStream fis = new FileInputStream(src);
             FileOutputStream fos = new FileOutputStream(dst)) {
            int n;
            while ((n = fis.read(buf)) > 0) fos.write(buf, 0, n);
        }
    }

    private static String readUtf8(File f) throws IOException {
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        byte[] buf = new byte[4096];
        try (FileInputStream fis = new FileInputStream(f)) {
            int n;
            while ((n = fis.read(buf)) > 0) bos.write(buf, 0, n);
        }
        return new String(bos.toByteArray(), StandardCharsets.UTF_8);
    }

    private static void writeUtf8(File f, String content) throws IOException {
        File parent = f.getParentFile();
        if (parent != null) parent.mkdirs();
        try (FileOutputStream fos = new FileOutputStream(f)) {
            fos.write(content.getBytes(StandardCharsets.UTF_8));
        }
    }

    private static class CancelledException extends IOException {}
}
