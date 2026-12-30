package com.carrotvision3d.app;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;
import java.util.ArrayList;

/** Only the verified file is readable, and only via an explicit read grant. */
public final class UpdateProvider extends ContentProvider {
  static final Uri URI = Uri.parse("content://" + PhoneRelease.APP + ".updates/update.apk");
  static final String MIME = "application/vnd.android.package-archive";

  static File file(Context app) { return new File(app.getCacheDir(), "verified-update.apk"); }

  @Override public boolean onCreate() { return true; }
  @Override public String getType(Uri uri) { return URI.equals(uri) ? MIME : null; }

  @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
    if (!URI.equals(uri) || !"r".equals(mode)) throw new FileNotFoundException();
    return ParcelFileDescriptor.open(file(getContext()), ParcelFileDescriptor.MODE_READ_ONLY);
  }

  @Override public Cursor query(Uri uri, String[] columns, String where, String[] args, String sort) {
    if (!URI.equals(uri)) throw new IllegalArgumentException();
    if (columns == null) columns = new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
    ArrayList<String> names = new ArrayList<>();
    ArrayList<Object> values = new ArrayList<>();
    for (String column : columns) {
      if (OpenableColumns.DISPLAY_NAME.equals(column)) {
        names.add(column);
        values.add("CarrotTM.apk");
      } else if (OpenableColumns.SIZE.equals(column)) {
        names.add(column);
        values.add(file(getContext()).length());
      }
    }
    MatrixCursor result = new MatrixCursor(names.toArray(new String[0]));
    result.addRow(values);
    return result;
  }

  @Override public Uri insert(Uri u, ContentValues v) { throw new UnsupportedOperationException(); }
  @Override public int update(Uri u, ContentValues v, String w, String[] a) { throw new UnsupportedOperationException(); }
  @Override public int delete(Uri u, String w, String[] a) { throw new UnsupportedOperationException(); }
}
