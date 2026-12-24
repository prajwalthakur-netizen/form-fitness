package com.prajwal.formfitness;

import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private View contentView;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        contentView = findViewById(android.R.id.content);
        applySystemBarColors(false);

        ViewCompat.setOnApplyWindowInsetsListener(contentView, (view, windowInsets) -> {
            Insets sysInsets = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars()
                    | WindowInsetsCompat.Type.displayCutout()
            );
            Insets imeInsets = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
            boolean imeVisible = windowInsets.isVisible(WindowInsetsCompat.Type.ime());

            int bottomPadding = Math.max(sysInsets.bottom, imeInsets.bottom);
            view.setPadding(sysInsets.left, sysInsets.top, sysInsets.right, bottomPadding);

            if (bridge != null && bridge.getWebView() != null) {
                final String js = "document.body.classList.toggle('keyboard-open', " + imeVisible + ");";
                bridge.getWebView().post(() -> bridge.getWebView().evaluateJavascript(js, null));
            }

            return WindowInsetsCompat.CONSUMED;
        });

        // Expose lightweight native theme helper to keep status bar icons readable
        if (bridge != null && bridge.getWebView() != null) {
            WebView webView = bridge.getWebView();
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

    private void applySystemBarColors(boolean isLightTheme) {
        int bgColor = isLightTheme ? Color.parseColor("#F6F8FB") : Color.parseColor("#0A0A0C");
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
    }
}
