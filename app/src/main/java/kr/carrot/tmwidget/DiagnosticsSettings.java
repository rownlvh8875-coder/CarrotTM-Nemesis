package kr.carrot.tmwidget;

import android.app.AlertDialog;
import android.content.DialogInterface;
import android.os.Handler;
import android.view.View;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.CompoundButton;
import android.widget.LinearLayout;
import android.widget.Spinner;
import android.widget.TextView;
import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

/** Settings UI. Scanning a stick, reading crash records and writing archives stay off the UI thread. */
final class DiagnosticsSettings {
    private final MainActivity activity;
    private final Handler main = new Handler();
    private final TextView status;
    private final Button export, crash;
    private List<String> reports;
    private int generation;
    private boolean resumed, scanning;
    private String notice = "";
    private AlertDialog dialog;

    DiagnosticsSettings(MainActivity activity, LinearLayout form) {
        this.activity = activity;
        export = activity.button("진단 묶음 내보내기");
        form.addView(export);
        status = activity.label("", 14, 0xffbcc8d2);
        form.addView(status);
        Button transitions = activity.button("최근 3D 화면 전환");
        form.addView(transitions);
        transitions.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                String entries = ScreenTransitions.history(DiagnosticsSettings.this.activity);
                dialog = new AlertDialog.Builder(DiagnosticsSettings.this.activity)
                        .setTitle("최근 3D 화면 전환")
                        .setMessage(entries.isEmpty() ? "기록된 화면 전환이 없습니다." : entries)
                        .setPositiveButton("닫기", null).show();
            }
        });
        crash = activity.button("이전 실행 오류");
        crash.setVisibility(View.GONE);
        form.addView(crash);
        export.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { scan(); }
        });
        crash.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                if (reports == null || reports.isEmpty()) return;
                StringBuilder text = new StringBuilder();
                for (String report : reports) text.append(report).append('\n');
                dialog = new AlertDialog.Builder(DiagnosticsSettings.this.activity)
                        .setTitle("이전 실행 오류 · UTC 시각 / 앱 버전").setMessage(text.toString())
                        .setPositiveButton("닫기", null).show();
            }
        });
    }

    void resume() {
        resumed = true;
        final int request = ++generation;
        final File files = activity.getFilesDir();
        new Thread(new Runnable() {
            @Override public void run() {
                try {
                    final List<String> found = CrashJournal.reports(files);
                    main.post(new Runnable() {
                        @Override public void run() {
                            if (!resumed || request != generation) return;
                            reports = found;
                            crash.setVisibility(found.isEmpty() ? View.GONE : View.VISIBLE);
                            if (!found.isEmpty()) {
                                String latest = found.get(0);
                                int end = latest.indexOf('\n');
                                crash.setText("이전 실행 오류 " + found.size() + "개 · "
                                        + (end > 0 ? latest.substring(0, end) : "상세 보기"));
                            }
                        }
                    });
                } catch (IOException | RuntimeException unreadable) {
                    main.post(new Runnable() {
                        @Override public void run() {
                            if (!resumed || request != generation) return;
                            notice = "이전 오류 기록을 읽을 수 없습니다.";
                            refresh.run();
                        }
                    });
                }
            }
        }, "tm-crash-summary").start();
        refresh.run();
    }

    void pause() {
        resumed = false;
        scanning = false;
        generation++;
        main.removeCallbacks(refresh);
        if (dialog != null) { dialog.dismiss(); dialog = null; }
    }

    private final Runnable refresh = new Runnable() {
        @Override public void run() {
            main.removeCallbacks(this);
            if (!resumed) return;
            boolean busy = DiagnosticBundle.busy();
            String text = scanning ? "USB를 확인하는 중…" : busy || notice.isEmpty() ? DiagnosticBundle.message() : notice;
            status.setText(text);
            status.setVisibility(text.isEmpty() ? View.GONE : View.VISIBLE);
            export.setEnabled(!busy && !scanning);
            if (busy) main.postDelayed(this, 400);
        }
    };

    private void scan() {
        if (scanning || DiagnosticBundle.busy()) return;
        scanning = true;
        final int request = generation;
        refresh.run();
        new Thread(new Runnable() {
            @Override public void run() {
                List<MountedUsb> list;
                try { list = MountedUsb.discover(); }
                catch (IOException | RuntimeException missing) { list = new ArrayList<MountedUsb>(); }
                final List<MountedUsb> result = list;
                main.post(new Runnable() {
                    @Override public void run() {
                        if (!resumed || generation != request) return;
                        scanning = false;
                        notice = result.isEmpty() ? "쓸 수 있는 USB를 찾지 못했습니다. USB 연결과 루트 쓰기 권한을 확인하세요." : "";
                        refresh.run();
                        if (!result.isEmpty()) confirm(result);
                    }
                });
            }
        }, "tm-usb-scan").start();
    }

    private void confirm(final List<MountedUsb> devices) {
        LinearLayout panel = new LinearLayout(activity);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setPadding(activity.dp(16), activity.dp(8), activity.dp(16), 0);
        String[] paths = new String[devices.size()];
        for (int i = 0; i < paths.length; i++) paths[i] = devices.get(i).root.getPath();
        panel.addView(activity.label("보존한 주행 기록, 성능·오류 로그, 화면 전환 시각·앱 패키지명과 표시 설정을 선택한 USB 루트에 ZIP으로 저장합니다.", 15, 0xffedf1f5));
        final Spinner destination = new Spinner(activity);
        ArrayAdapter<String> adapter = new ArrayAdapter<String>(activity, android.R.layout.simple_spinner_item, paths);
        adapter.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);
        destination.setAdapter(adapter);
        panel.addView(destination);
        final CheckBox remove = new CheckBox(activity);
        remove.setText("위치 제거");
        remove.setChecked(true);
        panel.addView(remove);
        final TextView explanation = activity.label("", 14, 0xffffc98b);
        panel.addView(explanation);
        final String safe = "사본의 위치 좌표를 0으로 바꾸고 목적지·도로명 등 위치 단서를 제거합니다.";
        explanation.setText(safe);
        remove.setOnCheckedChangeListener(new CompoundButton.OnCheckedChangeListener() {
            @Override public void onCheckedChanged(CompoundButton v, boolean checked) {
                explanation.setText(checked ? safe : "원본 내보내기 · GPS 위치, 이동 경로와 목적지 등 수신 원문이 USB에 저장됩니다.");
            }
        });
        dialog = new AlertDialog.Builder(activity).setTitle("진단 묶음 내보내기").setView(panel)
                .setNegativeButton("취소", null).setPositiveButton("USB에 내보내기", new DialogInterface.OnClickListener() {
                    @Override public void onClick(DialogInterface d, int which) {
                        notice = "";
                        DiagnosticBundle.start((TmRoadApplication) activity.getApplication(),
                                devices.get(destination.getSelectedItemPosition()), remove.isChecked());
                        refresh.run();
                    }
                }).show();
    }
}
