package app.drill;
import android.app.*;
import android.content.*;
import java.util.Calendar;
public class Remind extends BroadcastReceiver {
  static void schedule(Context c) {
    String t = c.getSharedPreferences("p", 0).getString("time", "");
    AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
    PendingIntent pi = PendingIntent.getBroadcast(c, 1, new Intent(c, Remind.class).setAction("remind"), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    am.cancel(pi);
    if (!t.matches("\\d\\d:\\d\\d")) return;
    Calendar k = Calendar.getInstance();
    k.set(Calendar.HOUR_OF_DAY, Integer.parseInt(t.substring(0, 2)));
    k.set(Calendar.MINUTE, Integer.parseInt(t.substring(3)));
    k.set(Calendar.SECOND, 0);
    if (k.getTimeInMillis() <= System.currentTimeMillis()) k.add(Calendar.DATE, 1);
    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, k.getTimeInMillis(), pi);
  }
  // e.g. "12 cards to review (MCQ 8, Writing 4)"; null when nothing is due
  static String due(Context c) {
    SharedPreferences p = c.getSharedPreferences("p", 0);
    Calendar k = Calendar.getInstance();
    k.add(Calendar.HOUR_OF_DAY, -p.getInt("dayStart", 4));
    String today = String.format(java.util.Locale.US, "%tF", k);
    try {
      org.json.JSONArray a = new org.json.JSONArray(p.getString("dues", "[]"));
      int[] n = new int[3];
      for (int i = 0; i < a.length(); i++) {
        String[] x = a.getString(i).split("\\|");
        if (x[0].compareTo(today) <= 0) n["writing".equals(x[1]) ? 1 : "long".equals(x[1]) ? 2 : 0]++;
      }
      int all = n[0] + n[1] + n[2];
      if (all == 0) return null;
      String parts = "";
      String[] names = {"MCQ", "Writing", "Long"};
      for (int i = 0; i < 3; i++) if (n[i] > 0) parts += (parts.isEmpty() ? "" : ", ") + names[i] + " " + n[i];
      return all + (all == 1 ? " card" : " cards") + " to review (" + parts + ")";
    } catch (Exception e) { return null; }
  }
  @Override public void onReceive(Context c, Intent i) {
    String text = due(c);
    if ("remind".equals(i.getAction()) && text != null) try {
      NotificationManager m = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
      Class<?> ch = Class.forName("android.app.NotificationChannel");
      Object o = ch.getConstructor(String.class, CharSequence.class, int.class).newInstance("study", "Study reminder", 3);
      NotificationManager.class.getMethod("createNotificationChannel", ch).invoke(m, o);
      Notification.Builder b = new Notification.Builder(c);
      Notification.Builder.class.getMethod("setChannelId", String.class).invoke(b, "study");
      b.setSmallIcon(R.drawable.stat).setContentTitle("Flashcard Drill").setContentText(text).setAutoCancel(true)
       .setContentIntent(PendingIntent.getActivity(c, 0, new Intent(c, Main.class), PendingIntent.FLAG_IMMUTABLE));
      m.notify(1, b.build());
    } catch (Exception e) { android.util.Log.e("drill", "notify", e); }
    schedule(c);
  }
}
