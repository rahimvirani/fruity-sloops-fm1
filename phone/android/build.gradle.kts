// SPDX-License-Identifier: GPL-3.0-only
// Fruity Sloops: the Android app. No library: the web page in phone/www, and five Kotlin files around it.
plugins { id("com.android.application") version "9.5.3" }
android {
    namespace = "io.github.rahimvirani.fruitysloops"
    compileSdk = 36
    defaultConfig { applicationId = namespace; minSdk = 29; targetSdk = 36; versionCode = 1; versionName = "0.1" }
    buildFeatures { buildConfig = true }
    /* a release signed with the key that FS_KEYSTORE names (its password in FS_KEYSTORE_PASSWORD, the key called "fruity"); without it, unsigned */
    System.getenv("FS_KEYSTORE")?.let { f -> signingConfigs.create("ours") { storeFile = file(f); storePassword = System.getenv("FS_KEYSTORE_PASSWORD"); keyAlias = "fruity"; keyPassword = storePassword }; buildTypes["release"].signingConfig = signingConfigs["ours"] }
    sourceSets["main"].assets.srcDirs("../www")                 // (the same page as on the iPhone)
    androidResources { ignoreAssetsPattern = "!.*:!*.md" }
}
