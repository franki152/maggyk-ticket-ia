package com.maggyk.ticket.personal;
import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.*;
import java.util.UUID;

/** Read-only URI grants for individual temporary share files; never exposes app storage. */
public final class ShareFileProvider extends ContentProvider {
    @Override public boolean onCreate() { return true; }
    private static File directory(Context context) { return new File(context.getCacheDir(),"shares"); }
    static Uri createFile(Context context,String name,byte[] bytes) throws IOException {
        File directory = directory(context); if (!directory.exists() && !directory.mkdirs()) throw new IOException("No se pudo preparar el archivo.");
        File file = new File(directory,UUID.randomUUID()+"-"+name);
        try (FileOutputStream stream = new FileOutputStream(file)) { stream.write(bytes); }
        return new Uri.Builder().scheme("content").authority(context.getPackageName()+".files").appendPath(file.getName()).build();
    }
    static void cleanOldFiles(Context context) {
        File[] files = directory(context).listFiles(); if (files == null) return;
        long cutoff = System.currentTimeMillis() - 24 * 60 * 60 * 1000L;
        for (File file : files) if (file.isFile() && file.lastModified() < cutoff) file.delete();
    }
    private File resolve(Uri uri) throws FileNotFoundException {
        if (getContext() == null || !"content".equals(uri.getScheme()) || !(getContext().getPackageName()+".files").equals(uri.getAuthority()) || uri.getPathSegments().size() != 1) throw new FileNotFoundException();
        String name = uri.getLastPathSegment();
        if (name == null || !name.matches("[0-9a-f-]{36}-[A-Za-z0-9._-]+\\.(png|pdf)")) throw new FileNotFoundException();
        File base = directory(getContext()), file = new File(base,name);
        try { if (!base.getCanonicalFile().equals(file.getCanonicalFile().getParentFile()) || !file.isFile()) throw new FileNotFoundException(); }
        catch (IOException e) { throw new FileNotFoundException(); }
        return file;
    }
    @Override public ParcelFileDescriptor openFile(Uri uri,String mode) throws FileNotFoundException {
        if (!"r".equals(mode)) throw new FileNotFoundException("Read-only");
        return ParcelFileDescriptor.open(resolve(uri),ParcelFileDescriptor.MODE_READ_ONLY);
    }
    @Override public String getType(Uri uri) { try { return resolve(uri).getName().endsWith(".pdf") ? "application/pdf" : "image/png"; } catch (FileNotFoundException e) { return null; } }
    @Override public Cursor query(Uri uri,String[] projection,String selection,String[] args,String sort) {
        try {
            File file = resolve(uri); String[] columns = projection == null ? new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE} : projection;
            MatrixCursor cursor = new MatrixCursor(columns); Object[] row = new Object[columns.length];
            for (int i=0;i<columns.length;i++) { if (OpenableColumns.DISPLAY_NAME.equals(columns[i])) row[i] = file.getName().substring(37); else if (OpenableColumns.SIZE.equals(columns[i])) row[i] = file.length(); }
            cursor.addRow(row); return cursor;
        } catch (FileNotFoundException e) { return null; }
    }
    @Override public Uri insert(Uri uri,ContentValues values) { throw new UnsupportedOperationException("Read-only"); }
    @Override public int update(Uri uri,ContentValues values,String selection,String[] args) { throw new UnsupportedOperationException("Read-only"); }
    @Override public int delete(Uri uri,String selection,String[] args) { throw new UnsupportedOperationException("Read-only"); }
}
