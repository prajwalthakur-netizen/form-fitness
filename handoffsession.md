# FORM Fitness — Session Handoff

Last updated: 2026-12-23

## 1. Project overview

- App name: **FORM Fitness**
- GitHub repository: https://github.com/prajwalthakur-netizen/form-fitness
- Default branch: `main`
- App ID / Android package: `com.prajwal.formfitness`
- Frontend stack: React + Vite
- Android wrapper: Capacitor
- Goal in this session: build a downloadable Android **debug APK** in the cloud without installing or using Android Studio on the office PC.

The project is a Capacitor app. The web frontend is built first, then Capacitor syncs the web assets and native Android project, and Gradle creates the APK.

## 2. Files and configuration involved

### GitHub Actions workflow

Created `.github/workflows/android-apk.yml`.

Workflow name: `Build FORM Fitness Debug APK`

It runs:
- Manually via `workflow_dispatch`
- Automatically on pushes to `main` when relevant source/build files change

The workflow:
1. Checks out the repository.
2. Sets up Node.js 24.
3. Sets up Java 21 (Temurin).
4. Sets up Android SDK and installs platform-tools, Android platform 36, and build-tools 36.0.0.
5. Runs `npm ci`.
6. Runs `npm run build`.
7. Runs `npx cap sync android`.
8. Runs `./gradlew assembleDebug --no-daemon --stacktrace` from the `android` directory.
9. Uploads the APK as a GitHub Actions artifact named `form-fitness-debug-apk`, retained for 14 days.

Workflow file:
https://github.com/prajwalthakur-netizen/form-fitness/blob/main/.github/workflows/android-apk.yml

### Android / Capacitor settings

Current values checked in the repository:
- `capacitor.config.json`: appId `com.prajwal.formfitness`, appName `FORM Fitness`, webDir `dist`, Android scheme `https`.
- Gradle wrapper: Gradle `9.8.2`.
- Android Gradle Plugin in `android/build.gradle`: `9.4.1`.
- Java used in CI: `21`.
- Node.js used in CI: `24`.
- `android/variables.gradle`: minSdk `26`, compileSdk `36`, targetSdk `36`.
- `android/variables.gradle`: `androidxCoreVersion = '1.17.0'`.

Do **not** downgrade Gradle to 8.2 as a workaround. This project is configured for Gradle 9.8.2 and AGP 9.4.1.

## 3. Build failures encountered and fixes

### Failure 1 — Android SDK setup tried to install old tools package
The first workflow failed during Android SDK setup with a message like:
`Failed to find package 'tools'`.

Fix: configured the Android SDK setup action with `packages: platform-tools`, while installing the required SDK packages in a separate step.

### Failure 2 — Android platform 37 unavailable in the runner
The next failure was:
`Failed to find package 'platforms;android-37'`.

Fix: workflow SDK packages changed to `platforms;android-36` and `build-tools;36.0.0`. The Android `compileSdkVersion` and `targetSdkVersion` were changed from 37 to 36.

### Failure 3 — Capacitor CLI required Node.js 24+
The web build passed but Capacitor sync failed because the CLI required Node.js >=24.

Fix: workflow now uses Node.js 24.

### Failure 4 — AndroidX Core required compile SDK 37
After SDK 36 was selected, Gradle reported that `androidx.core:core-ktx:1.19.1` and `androidx.core:core:1.19.1` require compiling against Android API 37 or later.

Fix: changed `androidxCoreVersion` in `android/variables.gradle` from `1.19.1` to `1.17.0`, which is intended to be compatible with compile SDK 36.

### Latest build status
The user subsequently reported that a workflow run completed successfully. This handoff records that report, but does not assert that every future run is guaranteed to pass. If a later run fails, inspect the logs for the exact failed step before changing more versions.

## 4. How to run the cloud build

1. Open https://github.com/prajwalthakur-netizen/form-fitness/actions
2. Select **Build FORM Fitness Debug APK**.
3. If a build has not started, click **Run workflow**, choose branch `main`, and click **Run workflow** again.
4. Open the latest run and wait for the green check mark.
5. In the run's Summary page, find **Artifacts**.
6. Click `form-fitness-debug-apk` to download the ZIP.
7. Extract the ZIP; the file inside is `app-debug.apk`.

GitHub Actions page:
https://github.com/prajwalthakur-netizen/form-fitness/actions

Artifact name: `form-fitness-debug-apk`

Expected APK path inside the build runner:
`android/app/build/outputs/apk/debug/app-debug.apk`

Artifacts are retained for 14 days, so download the APK before the artifact expires.

## 5. Install the APK on an Android phone

1. Transfer `app-debug.apk` to the phone (USB, Drive, or another trusted transfer method).
2. Open the APK on the phone.
3. If Android asks, allow installation from that source under the phone's **Install unknown apps** setting.
4. Tap **Install** and open FORM Fitness.

This is a **debug APK** for testing, not a signed release build for Play Store publishing.

## 6. Important considerations

- Changes pushed to relevant paths on `main` can trigger the workflow automatically; it can also be run manually.
- The frontend build and Capacitor sync are separate from the native Gradle build. If a failure occurs, read the failed step's logs rather than assuming the app code is the cause.
- `compileSdkVersion` controls which Android APIs the project compiles against; `targetSdkVersion` affects Android runtime behavior/compatibility. Both are currently 36 after the CI troubleshooting. Revisit these settings when upgrading Android dependencies or preparing a release.
- Do not commit passwords, signing keys, keystores, or other secrets to the public repository.
- For a future signed release APK, configure a secure Android keystore and GitHub Actions Secrets. Keep the debug build workflow separate until release signing is deliberately set up.
- If local code is edited after a successful build, push the changes to GitHub before expecting Actions to build the updated version.

## 7. Useful links

- Repository: https://github.com/prajwalthakur-netizen/form-fitness
- Actions/builds: https://github.com/prajwalthakur-netizen/form-fitness/actions
- Workflow YAML: https://github.com/prajwalthakur-netizen/form-fitness/blob/main/.github/workflows/android-apk.yml
- Android variables: https://github.com/prajwalthakur-netizen/form-fitness/blob/main/android/variables.gradle
- Gradle wrapper settings: https://github.com/prajwalthakur-netizen/form-fitness/blob/main/android/gradle/wrapper/gradle-wrapper.properties
