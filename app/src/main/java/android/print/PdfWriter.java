package android.print;

import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;

import java.io.File;

/**
 * Writes a WebView's print (its PrintDocumentAdapter) straight into a PDF file, without Android's print
 * screen, so the app can share the PDF at once ("Share PDF").
 *
 * In the android.print package because the constructors of LayoutResultCallback / WriteResultCallback are
 * not public in the SDK (the usual way apps write a WebView to PDF). If a phone refuses them, write() reports
 * false and the app falls back to Android's print screen ("Save as PDF").
 *
 * Also: Finishing, an adapter that tells the app when Android's print screen is closed, so the hidden page
 * that held the print can be removed (it was kept, and drawn behind the app, until the next print).
 */
public final class PdfWriter {
    private PdfWriter() { }

    public interface Done { void done(boolean ok); }

    public static void write(final PrintDocumentAdapter adapter, final File out, final Done done) {
        final boolean[] told = { false };
        final Done once = new Done() {
            @Override public void done(boolean ok) {
                if (told[0]) return;
                told[0] = true;
                try { adapter.onFinish(); } catch (Throwable t) { /* ignore */ }
                done.done(ok && out.length() > 0);
            }
        };
        try {
            final PrintAttributes attrs = new PrintAttributes.Builder()
                    .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                    .setResolution(new PrintAttributes.Resolution("pdf", "pdf", 300, 300))
                    .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                    .build();
            final CancellationSignal cancel = new CancellationSignal();
            adapter.onStart();
            adapter.onLayout(null, attrs, cancel, new PrintDocumentAdapter.LayoutResultCallback() {
                @Override public void onLayoutFinished(PrintDocumentInfo info, boolean changed) {
                    final ParcelFileDescriptor fd;
                    try {
                        fd = ParcelFileDescriptor.open(out, ParcelFileDescriptor.MODE_CREATE
                                | ParcelFileDescriptor.MODE_TRUNCATE | ParcelFileDescriptor.MODE_READ_WRITE);
                    } catch (Throwable t) { once.done(false); return; }
                    try {
                        adapter.onWrite(new PageRange[] { PageRange.ALL_PAGES }, fd, cancel, new PrintDocumentAdapter.WriteResultCallback() {
                            @Override public void onWriteFinished(PageRange[] pages) { close(fd); once.done(true); }
                            @Override public void onWriteFailed(CharSequence error) { close(fd); once.done(false); }
                            @Override public void onWriteCancelled() { close(fd); once.done(false); }
                        });
                    } catch (Throwable t) { close(fd); once.done(false); }
                }
                @Override public void onLayoutFailed(CharSequence error) { once.done(false); }
                @Override public void onLayoutCancelled() { once.done(false); }
            }, new Bundle());
        } catch (Throwable t) {
            once.done(false);
        }
    }

    private static void close(ParcelFileDescriptor fd) {
        try { fd.close(); } catch (Throwable t) { /* ignore */ }
    }

    /** Android's print screen with this adapter; whenClosed runs once the screen is closed (printed or not). */
    public static final class Finishing extends PrintDocumentAdapter {
        private final PrintDocumentAdapter inner;
        private final Runnable whenClosed;

        public Finishing(PrintDocumentAdapter inner, Runnable whenClosed) {
            this.inner = inner;
            this.whenClosed = whenClosed;
        }

        @Override public void onStart() { inner.onStart(); }

        @Override
        public void onLayout(PrintAttributes oldAttributes, PrintAttributes newAttributes, CancellationSignal cancellationSignal,
                             LayoutResultCallback callback, Bundle extras) {
            inner.onLayout(oldAttributes, newAttributes, cancellationSignal, callback, extras);
        }

        @Override
        public void onWrite(PageRange[] pages, ParcelFileDescriptor destination, CancellationSignal cancellationSignal,
                            WriteResultCallback callback) {
            inner.onWrite(pages, destination, cancellationSignal, callback);
        }

        @Override public void onFinish() {
            try { inner.onFinish(); } finally { whenClosed.run(); }
        }
    }
}
