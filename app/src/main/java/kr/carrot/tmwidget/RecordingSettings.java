package kr.carrot.tmwidget;

import android.app.AlertDialog;
import android.content.DialogInterface;
import android.os.Handler;
import android.view.View;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.CompoundButton;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.util.Locale;

final class RecordingSettings implements Runnable {
    private final MainActivity activity;
    private final DriveRecorder recorder = DriveRecorder.instance();
    private final Handler handler = new Handler();
    private final CheckBox enabled;
    private final Button limit, save;
    private final TextView stats;
    private boolean updating;

    RecordingSettings(MainActivity activity, LinearLayout form) {
        this.activity = activity;
        enabled = new CheckBox(activity);
        enabled.setText("주행 기록 · 기기 내부에만 저장");
        enabled.setTypeface(UiFont.get(activity.getResources()));
        form.addView(enabled);
        stats = activity.label("", 14, 0xffabb9c6);
        form.addView(stats);
        limit = activity.button("기록 용량 상한");
        form.addView(limit);
        save = activity.button("지금까지 주행 보존");
        form.addView(save);
        enabled.setOnCheckedChangeListener(new CompoundButton.OnCheckedChangeListener() {
            public void onCheckedChanged(CompoundButton button, boolean checked) {
                if (!updating && recorder.ready()) recorder.enable(checked);
                refresh();
            }
        });
        limit.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) {
                final int[] caps = {10, 50, 100, 200, 400};
                String[] choices = new String[caps.length];
                int current = -1;
                for (int i = 0; i < caps.length; i++) {
                    choices[i] = caps[i] + " MiB";
                    if (caps[i] == recorder.limit()) current = i;
                }
                new AlertDialog.Builder(activity).setTitle("최근 30분 기록 용량 상한")
                        .setSingleChoiceItems(choices, current, new DialogInterface.OnClickListener() {
                            public void onClick(DialogInterface d, int index) {
                                recorder.cap(caps[index]);
                                refresh();
                                d.dismiss();
                            }
                        }).setNegativeButton("취소", null).show();
            }
        });
        save.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) {
                if (recorder.stats().savedBytes == 0) recorder.preserve(false);
                else new AlertDialog.Builder(activity).setMessage("이전 보존 기록을 현재 주행 기록으로 교체할까요?")
                        .setPositiveButton("교체", new DialogInterface.OnClickListener() {
                            public void onClick(DialogInterface d, int which) { recorder.preserve(true); refresh(); }
                        }).setNegativeButton("취소", null).show();
                refresh();
            }
        });
        refresh();
    }

    void pause() { handler.removeCallbacks(this); }
    public void run() { pause(); refresh(); handler.postDelayed(this, 1000); }
    private void refresh() {
        updating = true;
        boolean ready = recorder.ready(), on = DriveCapture.enabled();
        enabled.setEnabled(ready);
        enabled.setChecked(on);
        updating = false;
        DriveRecorder.Stats s = recorder.stats();
        stats.setVisibility(on || s.bytes > 0 || s.savedBytes > 0 || !recorder.message().isEmpty() ? View.VISIBLE : View.GONE);
        long secs = s.durationMs / 1000;
        String text = String.format(Locale.KOREA, "최근 기록 %.2f MiB · %d분 %02d초\n보존 기록 %.2f MiB",
                s.bytes / 1048576.0, secs / 60, secs % 60, s.savedBytes / 1048576.0);
        if (on) text += s.minuteBytes < 0 ? "\n실차 원본 수신량 · 1분 측정 대기"
                : String.format(Locale.KOREA, "\n최근 완료 1분 원본 %,d B · %.1f B/s", s.minuteBytes, s.minuteBytes / 60.0);
        if (s.drops > 0) text += "\n대기열 초과로 누락된 관측 " + s.drops + "건";
        if (!recorder.message().isEmpty()) text += "\n" + recorder.message();
        if (!android.text.TextUtils.equals(stats.getText(), text)) stats.setText(text);
        limit.setText("최근 30분 용량 상한 · " + recorder.limit() + " MiB");
        limit.setEnabled(ready);
        save.setEnabled(ready && s.bytes > 0 && !recorder.saving());
    }
}
