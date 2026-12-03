package kr.carrot.tmwidget;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.SearchManager;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.text.InputFilter;
import android.view.KeyEvent;
import android.view.View;
import android.widget.TextView;
import android.view.inputmethod.EditorInfo;
import android.widget.EditText;
import android.widget.Toast;

/** Hands a user-initiated place search to interfaces advertised by the installed Gen5W navigator. */
final class StockDestinationSearch {
    private static final String PACKAGE = "com.mnsoft.navi";

    static void open(final OrbitActivity activity) {
        // Standard searchable activities can advertise ACTION_SEARCH without CATEGORY_DEFAULT.
        if (resolve(activity, search(""), false) == null && resolve(activity, map(""), true) == null) {
            openNavigator(activity);
            return;
        }
        final EditText field = new EditText(activity);
        field.setHint("장소 이름 또는 주소");
        field.setSingleLine(true);
        field.setImeOptions(EditorInfo.IME_ACTION_SEARCH | EditorInfo.IME_FLAG_NO_EXTRACT_UI);
        field.setFilters(new InputFilter[]{new InputFilter.LengthFilter(160)});
        final AlertDialog dialog = new AlertDialog.Builder(activity).setTitle("순정 내비 목적지 검색")
                .setView(field).setNegativeButton("취소", null).setPositiveButton("검색", null).create();
        dialog.show();
        View.OnClickListener submit = new View.OnClickListener() {
            @Override public void onClick(View view) {
                String query = field.getText().toString().trim();
                if (query.isEmpty()) {
                    field.setError("장소 이름 또는 주소를 입력하세요");
                    return;
                }
                dialog.dismiss();
                if (!launch(activity, search(query), false) && !launch(activity, map(query), true)) openNavigator(activity);
            }
        };
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(submit);
        field.setOnEditorActionListener(new TextView.OnEditorActionListener() {
            @Override public boolean onEditorAction(TextView view, int action, KeyEvent key) {
                if (action != EditorInfo.IME_ACTION_SEARCH) return false;
                dialog.getButton(AlertDialog.BUTTON_POSITIVE).performClick();
                return true;
            }
        });
    }

    private static Intent search(String query) {
        return new Intent(Intent.ACTION_SEARCH).setPackage(PACKAGE).putExtra(SearchManager.QUERY, query);
    }

    private static Intent map(String query) {
        return new Intent(Intent.ACTION_VIEW, Uri.parse("geo:0,0?q=" + Uri.encode(query))).setPackage(PACKAGE);
    }

    private static void openNavigator(OrbitActivity activity) {
        Intent home = activity.getPackageManager().getLaunchIntentForPackage(PACKAGE);
        boolean opened = launch(activity, home, false);
        Toast.makeText(activity, opened ? "순정 내비에서 목적지를 선택하세요" :
                "차량의 NAV 버튼을 짧게 눌러 순정 내비에서 검색하세요", Toast.LENGTH_LONG).show();
    }

    private static Intent resolve(Activity activity, Intent intent, boolean requireDefault) {
        if (intent == null) return null;
        PackageManager pm = activity.getPackageManager();
        ResolveInfo match = pm.resolveActivity(intent, requireDefault ? PackageManager.MATCH_DEFAULT_ONLY : 0);
        ActivityInfo info = match == null ? null : match.activityInfo;
        if (info == null || !PACKAGE.equals(info.packageName) || !info.exported || !info.enabled
                || !info.applicationInfo.enabled || (info.permission != null
                && pm.checkPermission(info.permission, activity.getPackageName()) != PackageManager.PERMISSION_GRANTED)) return null;
        return intent.setComponent(new ComponentName(info.packageName, info.name));
    }

    private static boolean launch(OrbitActivity activity, Intent request, boolean requireDefault) {
        try {
            Intent intent = resolve(activity, request, requireDefault);
            if (intent == null) return false;
            activity.startActivity(intent);
            activity.markedExit("목적지 검색");
            return true;
        } catch (ActivityNotFoundException unavailable) {
            return false;
        } catch (SecurityException denied) {
            return false;
        }
    }
}
