package app.drill;
import android.app.*;
import android.content.*;
import android.net.Uri;
import android.os.*;
import android.speech.tts.*;
import android.webkit.*;
import android.widget.*;
import java.io.OutputStream;
import java.security.*;
import java.util.Locale;
public class Main extends Activity {
  WebView web; TextToSpeech tts; SharedPreferences p; ValueCallback<Uri[]> pick; String saving;
  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    p = getSharedPreferences("p", 0);
    tts = new TextToSpeech(this, new TextToSpeech.OnInitListener() { public void onInit(int s) {} }, "com.google.android.tts");
    tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
      public void onStart(String id) {}
      public void onDone(String id) { done(id); }
      public void onError(String id) { done(id); }
    });
    web = new WebView(this);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setDatabaseEnabled(true); s.setMediaPlaybackRequiresUserGesture(false);
    web.addJavascriptInterface(new Bridge(), "AndroidApp");
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, String url) {
        Uri u = Uri.parse(url), home = Uri.parse(p.getString("url", ""));
        boolean mine = "https".equals(u.getScheme()) && u.getHost() != null && u.getHost().equals(home.getHost());
        if (mine && "/api/auth/login".equals(u.getPath())) { signIn(); return true; }
        if (mine) return false;
        try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) {}
        return true;
      }
      @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
        if (r.isForMainFrame()) ask("Could not load. Check the address and your internet.");
      }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams f) {
        if (pick != null) pick.onReceiveValue(null);
        pick = cb;
        try { startActivityForResult(f.createIntent().setType("*/*"), 1); } catch (Exception e) { pick = null; return false; }
        return true;
      }
    });
    final FrameLayout root = new FrameLayout(this);
    root.addView(web);
    setContentView(root);
    if (Build.VERSION.SDK_INT >= 28) try {
      android.view.WindowManager.LayoutParams lp = getWindow().getAttributes();
      lp.getClass().getField("layoutInDisplayCutoutMode").setInt(lp, 1);
      getWindow().setAttributes(lp);
    } catch (Exception e) {}
    // Full screen stops Android resizing for the keyboard, so make room by hand.
    root.getViewTreeObserver().addOnGlobalLayoutListener(new android.view.ViewTreeObserver.OnGlobalLayoutListener() {
      public void onGlobalLayout() {
        android.graphics.Rect r = new android.graphics.Rect();
        root.getWindowVisibleDisplayFrame(r);
        int full = root.getRootView().getHeight(), gap = full - r.bottom, pad = gap > full * 0.15 ? gap : 0;
        if (root.getPaddingBottom() != pad) root.setPadding(0, 0, 0, pad);
      }
    });
    checkUpdate();
    if (Build.VERSION.SDK_INT >= 33) requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 0);
    Remind.schedule(this);
    if (p.getString("url", "").isEmpty()) ask("Paste your web app address"); else web.loadUrl(p.getString("url", ""));
    onNewIntent(getIntent());
  }
  void ask(String title) {
    final EditText e = new EditText(this);
    e.setSingleLine(); e.setText(p.getString("url", "https://flashcard-drill."));
    new AlertDialog.Builder(this).setTitle(title).setView(e).setCancelable(false).setPositiveButton("Open", new DialogInterface.OnClickListener() {
      public void onClick(DialogInterface d, int w) {
        String u = e.getText().toString().trim().replaceFirst("^https?://", "").replaceFirst("/.*$", "");
        p.edit().putString("url", "https://" + u + "/").apply();
        web.loadUrl("https://" + u + "/");
      }
    }).show();
  }
  void signIn() {
    try {
      String v = java.util.UUID.randomUUID().toString() + java.util.UUID.randomUUID();
      p.edit().putString("verifier", v).apply();
      StringBuilder h = new StringBuilder();
      for (byte x : MessageDigest.getInstance("SHA-256").digest(v.getBytes("UTF-8"))) h.append(String.format("%02x", x & 255));
      startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(p.getString("url", "") + "api/auth/login?app=" + h)));
    } catch (Exception e) { Toast.makeText(this, "Could not open the browser", Toast.LENGTH_LONG).show(); }
  }
  @Override public void onWindowFocusChanged(boolean f) {
    super.onWindowFocusChanged(f);
    // immersive sticky: hides status and navigation bars; a swipe shows them briefly
    if (f) getWindow().getDecorView().setSystemUiVisibility(0x1000 | 0x400 | 0x200 | 0x100 | 0x4 | 0x2);
  }
  void checkUpdate() {
    final String repo = getString(R.string.repo);
    new Thread() { public void run() {
      try {
        java.net.URLConnection c = new java.net.URL("https://api.github.com/repos/" + repo + "/releases/latest").openConnection();
        java.util.Scanner in = new java.util.Scanner(c.getInputStream(), "UTF-8").useDelimiter("\\A");
        org.json.JSONObject j = new org.json.JSONObject(in.next());
        in.close();
        int latest = Integer.parseInt(j.getString("tag_name").substring(1));
        if (latest <= getPackageManager().getPackageInfo(getPackageName(), 0).versionCode) return;
        final String apk = j.getJSONArray("assets").getJSONObject(0).getString("browser_download_url");
        runOnUiThread(new Runnable() { public void run() {
          if (isFinishing()) return;
          new AlertDialog.Builder(Main.this).setTitle("Update available").setNegativeButton("Later", null)
            .setPositiveButton("Update", new DialogInterface.OnClickListener() { public void onClick(DialogInterface d, int w) { install(apk); } }).show();
        } });
      } catch (Exception e) { android.util.Log.w("drill", "update check", e); }
    } }.start();
  }
  void install(final String url) {
    Toast.makeText(this, "Downloading update…", Toast.LENGTH_LONG).show();
    new Thread() { public void run() {
      try {
        android.content.pm.PackageInstaller pi = getPackageManager().getPackageInstaller();
        int id = pi.createSession(new android.content.pm.PackageInstaller.SessionParams(1));
        android.content.pm.PackageInstaller.Session s = pi.openSession(id);
        java.io.InputStream in = new java.net.URL(url).openStream();
        OutputStream o = s.openWrite("apk", 0, -1);
        byte[] buf = new byte[65536];
        for (int n; (n = in.read(buf)) > 0;) o.write(buf, 0, n);
        s.fsync(o); o.close(); in.close();
        // 0x02000000 = FLAG_MUTABLE: the installer adds its result to this intent
        PendingIntent back = PendingIntent.getActivity(Main.this, 3, new Intent(Main.this, Main.class), PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? 0x02000000 : 0));
        s.commit(back.getIntentSender());
      } catch (Exception e) {
        runOnUiThread(new Runnable() { public void run() { Toast.makeText(Main.this, "Update failed", Toast.LENGTH_LONG).show(); } });
      }
    } }.start();
  }
  @Override protected void onNewIntent(Intent i) {
    int status = i.getIntExtra("android.content.pm.extra.STATUS", -99);
    if (status == -1) { startActivity((Intent) i.getParcelableExtra("android.intent.extra.INTENT")); return; }
    if (status > 0) { Toast.makeText(this, "Update not installed", Toast.LENGTH_LONG).show(); return; }
    Uri u = i.getData();
    if (u == null || !"flashcarddrill".equals(u.getScheme()) || u.getQueryParameter("code") == null) return;
    web.loadUrl(p.getString("url", "") + "api/auth/handoff?code=" + Uri.encode(u.getQueryParameter("code")) + "&verifier=" + p.getString("verifier", ""));
  }
  void done(final String id) {
    runOnUiThread(new Runnable() { public void run() { web.evaluateJavascript("window.__spoken&&window.__spoken('" + id.replaceAll("\\D", "") + "')", null); } });
  }
  @Override protected void onActivityResult(int q, int r, Intent d) {
    if (q == 1 && pick != null) { pick.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(r, d)); pick = null; }
    if (q == 2 && r == RESULT_OK && d != null && saving != null) try {
      OutputStream o = getContentResolver().openOutputStream(d.getData());
      o.write(saving.getBytes("UTF-8")); o.close(); saving = null;
      Toast.makeText(this, "Saved", Toast.LENGTH_SHORT).show();
    } catch (Exception e) { Toast.makeText(this, "Save failed", Toast.LENGTH_LONG).show(); }
  }
  @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else moveTaskToBack(true); }
  @Override protected void onDestroy() { tts.shutdown(); super.onDestroy(); }
  class Bridge {
    @JavascriptInterface public void speak(String id, String text, String voice, float rate) {
      Locale l = voice.contains("UK") ? Locale.UK : voice.contains("US") ? Locale.US : voice.contains("hi") || voice.startsWith("Google ह") ? new Locale("hi", "IN") : Locale.getDefault();
      tts.setLanguage(l);
      String want = voice.endsWith("Female") ? "en-gb-x-gba-local" : voice.endsWith("Male") ? "en-gb-x-rjs-local" : "";
      if (!want.isEmpty() && tts.getVoices() != null) for (Voice v : tts.getVoices()) if (v.getName().equals(want)) tts.setVoice(v);
      tts.setSpeechRate(rate);
      int max = TextToSpeech.getMaxSpeechInputLength();
      if (tts.speak(text.length() > max ? text.substring(0, max) : text, TextToSpeech.QUEUE_FLUSH, null, id) != TextToSpeech.SUCCESS) done(id);
    }
    @JavascriptInterface public void stop() { tts.stop(); }
    @JavascriptInterface public void setDues(String dues, int dayStart) { p.edit().putString("dues", dues).putInt("dayStart", dayStart).apply(); }
    @JavascriptInterface public String getReminder() { return p.getString("time", ""); }
    @JavascriptInterface public void setReminder(String t) { p.edit().putString("time", t).apply(); Remind.schedule(Main.this); }
    @JavascriptInterface public void save(final String name, final String text) {
      runOnUiThread(new Runnable() { public void run() {
        saving = text;
        startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json").putExtra(Intent.EXTRA_TITLE, name), 2);
      } });
    }
  }
}
