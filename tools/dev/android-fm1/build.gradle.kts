// SPDX-License-Identifier: GPL-3.0-only
// The Android tests' FM-1 (tools/dev/android-test.cjs): a small app that is a MIDI device to Android, as a plugged in FM-1
// is, and passes its bytes to the emulated one on the computer. Plugged in and unplugged by the test (Cable.kt).
plugins { id("com.android.application") }
android {
    namespace = "io.github.rahimvirani.fruitysloops.fm1"
    compileSdk = 36
    defaultConfig { applicationId = namespace; minSdk = 29; targetSdk = 33; versionCode = 1; versionName = "1" }
}
