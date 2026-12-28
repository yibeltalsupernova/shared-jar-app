# Android platform

The Android native project is generated from the checked-in Capacitor configuration during the GitHub Actions build:

```bash
npm ci
npm run build
npx cap add android
npx cap sync android
```

This keeps the initial integration focused on the debug APK pipeline and avoids committing generated Gradle/IDE state before the first successful runner build. The workflow removes this marker and generates the platform directory on its ephemeral runner.

Application ID: `com.sharedjar.app`
Display name: `Shared Jar`

Signed release builds are intentionally deferred.
