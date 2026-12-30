// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops: the Android app. No library: the web page in phone/www, and five Kotlin files around it.
plugins { id("com.android.application") version "9.5.3" }
android {
    namespace = "io.github.rahimvirani.fruitysloops"
    compileSdk = 36
    defaultConfig { applicationId = namespace; minSdk = 29; targetSdk = 36; versionCode = 1; versionName = "0.1" }
    buildFeatures { buildConfig = true }
    sourceSets["main"].assets.srcDirs("../www")                 // (the same page as on the iPhone)
    androidResources { ignoreAssetsPattern = "!.*:!*.md" }
}
