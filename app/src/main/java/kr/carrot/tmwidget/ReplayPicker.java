package kr.carrot.tmwidget;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.DialogInterface;
import android.content.SharedPreferences;

import java.io.File;
import java.util.ArrayList;

/** Lists only captures that the user explicitly preserved in app-private storage. */
final class ReplayPicker {
    static void show(final Activity activity, final SharedPreferences prefs, final Runnable selected) {
        final AlertDialog loading = new AlertDialog.Builder(activity).setTitle("저장된 주행 기록")
                .setMessage("목록 읽는 중").setNegativeButton("취소", null).show();
        new Thread(new Runnable() {
            @Override public void run() {
                final ArrayList<String> sessions = new ArrayList<String>();
                for (File dir : DriveRecorder.savedSessions(activity)) sessions.add(dir.getName());
                activity.runOnUiThread(new Runnable() {
                    @Override public void run() {
                        if (activity.isFinishing() || activity.isDestroyed() || !loading.isShowing()) return;
                        loading.dismiss();
                        AlertDialog.Builder dialog = new AlertDialog.Builder(activity).setTitle("저장된 주행 기록");
                        if (sessions.isEmpty()) {
                            dialog.setMessage("보존한 주행 기록이 없습니다.").setPositiveButton("닫기", null);
                        } else {
                            dialog.setItems(sessions.toArray(new String[sessions.size()]), new DialogInterface.OnClickListener() {
                                @Override public void onClick(DialogInterface d, int which) {
                                    chooseRate(activity, prefs, sessions.get(which), selected);
                                }
                            }).setNegativeButton("취소", null);
                        }
                        dialog.show();
                    }
                });
            }
        }, "TM-replay-list").start();
    }

    private static void chooseRate(Activity activity, final SharedPreferences prefs, final String session,
                                   final Runnable selected) {
        new AlertDialog.Builder(activity).setTitle("처음부터 재생")
                .setItems(new String[]{"1배속", "4배속"}, new DialogInterface.OnClickListener() {
                    @Override public void onClick(DialogInterface d, int which) {
                        prefs.edit().putString("mode", "sim").putString("replay_session", session)
                                .putInt("replay_rate", which == 1 ? 4 : 1)
                                .putInt("replay_start", prefs.getInt("replay_start", 0) + 1).apply();
                        selected.run();
                    }
                }).setNegativeButton("취소", null).show();
    }

    private ReplayPicker() {}
}
