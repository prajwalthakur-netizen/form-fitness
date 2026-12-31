package com.prajwal.formfitness;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {

    private View contentView;
    private String pendingExportJson;
    private String lastInsetKey = "";

    private ActivityResultLauncher<Intent> exportLauncher;
    private ActivityResultLauncher<Intent> importLauncher;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        exportLauncher = registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(),
            result -> {
                if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
                    Uri uri = result.getData().getData();
                    if (uri != null && pendingExportJson != null) {
                        writeBackupToUri(uri, pendingExportJson);
                    } else {
                        sendExportResult("cancelled", "");
                    }
                } else {
                    sendExportResult("cancelled", "");
                }
                pendingExportJson = null;
            }
        );

        importLauncher = registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(),
            result -> {
                if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
                    Uri uri = result.getData().getData();
                    if (uri != null) {
                        readBackupFromUri(uri);
                        return;
                    }
                }
                sendImportResult("cancelled", "", "");
            }
        );

        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        Window window = getWindow();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = window.getAttributes();
            lp.layoutInDisplayCutoutMode =
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            window.setAttributes(lp);
        }
        window.setStatusBarColor(Color.TRANSPARENT);
        window.setNavigationBarColor(Color.TRANSPARENT);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.setNavigationBarContrastEnforced(false);
            window.setStatusBarContrastEnforced(false);
        }

        contentView = findViewById(android.R.id.content);
        applySystemBarColors(false);

        ViewCompat.setOnApplyWindowInsetsListener(contentView, (view, windowInsets) -> {
            Insets sysInsets = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars()
                    | WindowInsetsCompat.Type.displayCutout()
            );
            Insets imeInsets = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
            boolean imeVisible = windowInsets.isVisible(WindowInsetsCompat.Type.ime());

            // Extend WebView edge-to-edge behind status bar, notch & gesture bar.
            // Only apply bottom padding for the IME keyboard when visible.
            view.setPadding(0, 0, 0, imeVisible ? imeInsets.bottom : 0);

            if (bridge != null && bridge.getWebView() != null) {
                float density = getResources().getDisplayMetrics().density;
                int topPx = Math.round(sysInsets.top / density);
                int rightPx = Math.round(sysInsets.right / density);
                int bottomPx = imeVisible ? 0 : Math.round(sysInsets.bottom / density);
                int leftPx = Math.round(sysInsets.left / density);

                String insetKey = topPx + ":" + rightPx + ":" + bottomPx + ":" + leftPx + ":" + imeVisible;
                if (!insetKey.equals(lastInsetKey)) {
                    lastInsetKey = insetKey;
                    final String js =
                        "document.documentElement.style.setProperty('--safe-top','" + topPx + "px');"
                        + "document.documentElement.style.setProperty('--safe-right','" + rightPx + "px');"
                        + "document.documentElement.style.setProperty('--safe-bottom','" + bottomPx + "px');"
                        + "document.documentElement.style.setProperty('--safe-left','" + leftPx + "px');"
                        + "document.body.classList.toggle('keyboard-open', " + imeVisible + ");";
                    bridge.getWebView().post(() -> bridge.getWebView().evaluateJavascript(js, null));
                }
            }

            return WindowInsetsCompat.CONSUMED;
        });

        // Expose lightweight native bridge for theme and SAF backup file picker
        if (bridge != null && bridge.getWebView() != null) {
            WebView webView = bridge.getWebView();
            clearWebViewCacheOnAppUpdate(webView);
            webView.addJavascriptInterface(new FormNativeBridge(), "FormNative");
        }

        // Route Android back button/gesture through the app before closing
        final OnBackPressedCallback backCallback = new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (bridge != null && bridge.getWebView() != null) {
                    bridge.getWebView().evaluateJavascript(
                        "(function(){return window.__handleBackButton ? window.__handleBackButton() : false;})()",
                        result -> {
                            boolean handled = "true".equals(result);
                            if (!handled) {
                                setEnabled(false);
                                getOnBackPressedDispatcher().onBackPressed();
                                setEnabled(true);
                            }
                        }
                    );
                } else {
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                    setEnabled(true);
                }
            }
        };
        getOnBackPressedDispatcher().addCallback(this, backCallback);
    }

    private void clearWebViewCacheOnAppUpdate(WebView webView) {
        try {
            PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
            long currentVersionCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? info.getLongVersionCode()
                : info.versionCode;

            SharedPreferences prefs = getSharedPreferences("form_app_meta", MODE_PRIVATE);
            long lastVersionCode = prefs.getLong("last_version_code", -1L);

            if (currentVersionCode != lastVersionCode) {
                // Clear HTTP disk cache only; preserves localStorage, IndexedDB, and workout data
                webView.clearCache(true);
                prefs.edit().putLong("last_version_code", currentVersionCode).apply();
            }
        } catch (Exception ignored) {
            // Safe no-op if package metadata cannot be queried
        }
    }

    private void writeBackupToUri(Uri uri, String jsonContent) {
        try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
            if (out == null) {
                sendExportResult("error", "Could not open the selected location.");
                return;
            }
            out.write(jsonContent.getBytes(StandardCharsets.UTF_8));
            out.flush();
            sendExportResult("ok", "Backup saved successfully.");
        } catch (Exception e) {
            sendExportResult("error", "Could not save backup file.");
        }
    }

    private void readBackupFromUri(Uri uri) {
        try (InputStream in = getContentResolver().openInputStream(uri)) {
            if (in == null) {
                sendImportResult("error", "", "Could not open the selected file.");
                return;
            }
            ByteArrayOutputStream buffer = new ByteArrayOutputStream();
            byte[] chunk = new byte[4096];
            int bytesRead;
            while ((bytesRead = in.read(chunk)) != -1) {
                buffer.write(chunk, 0, bytesRead);
            }
            String text = buffer.toString(StandardCharsets.UTF_8.name());
            sendImportResult("ok", text, "");
        } catch (Exception e) {
            sendImportResult("error", "", "Could not read the selected backup file.");
        }
    }

    private void sendExportResult(String status, String message) {
        if (bridge == null || bridge.getWebView() == null) return;
        String js = "if (window.__onNativeExportResult) window.__onNativeExportResult("
            + JSONObject.quote(status) + ", " + JSONObject.quote(message) + ");";
        bridge.getWebView().post(() -> bridge.getWebView().evaluateJavascript(js, null));
    }

    private void sendImportResult(String status, String content, String message) {
        if (bridge == null || bridge.getWebView() == null) return;
        String js = "if (window.__onNativeImportResult) window.__onNativeImportResult("
            + JSONObject.quote(status) + ", "
            + JSONObject.quote(content) + ", "
            + JSONObject.quote(message) + ");";
        bridge.getWebView().post(() -> bridge.getWebView().evaluateJavascript(js, null));
    }

    private void applySystemBarColors(boolean isLightTheme) {
        int bgColor = isLightTheme ? Color.parseColor("#DCE7F7") : Color.parseColor("#111214");
        if (contentView != null) {
            contentView.setBackgroundColor(bgColor);
        }
        WindowInsetsControllerCompat controller =
            WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (controller != null) {
            controller.setAppearanceLightStatusBars(isLightTheme);
            controller.setAppearanceLightNavigationBars(isLightTheme);
        }
    }

    private class FormNativeBridge {
        @JavascriptInterface
        public void setTheme(final boolean isLight) {
            runOnUiThread(() -> applySystemBarColors(isLight));
        }

        @JavascriptInterface
        public void exportBackup(final String filename, final String jsonContent) {
            runOnUiThread(() -> {
                pendingExportJson = jsonContent;
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("application/json");
                intent.putExtra(Intent.EXTRA_TITLE, filename);
                try {
                    exportLauncher.launch(intent);
                } catch (Exception e) {
                    pendingExportJson = null;
                    sendExportResult("error", "Could not open file picker.");
                }
            });
        }

        @JavascriptInterface
        public void importBackup() {
            runOnUiThread(() -> {
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*");
                intent.putExtra(
                    Intent.EXTRA_MIME_TYPES,
                    new String[] {
                        "application/json",
                        "text/plain",
                        "application/octet-stream",
                    }
                );
                try {
                    importLauncher.launch(intent);
                } catch (Exception e) {
                    sendImportResult("error", "", "Could not open file picker.");
                }
            });
        }
    }
}
