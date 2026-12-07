plugins {
    id("com.android.application")
}

android {
    namespace = "dev.lyricsviewer"
    compileSdk = 36

    defaultConfig {
        applicationId = "dev.lyricsviewer"
        minSdk = 26
        targetSdk = 36
        versionCode = 6
        versionName = "0.6.0"
        manifestPlaceholders["appLabel"] = "Lyrics Viewer"
    }

    buildTypes {
        // The dev build is its own app, so it installs next to the release one
        // (signed with a different key) instead of replacing it and its library.
        debug {
            applicationIdSuffix = ".dev"
            versionNameSuffix = "-dev"
            manifestPlaceholders["appLabel"] = "Lyrics Viewer Dev"
        }
        release {
            isMinifyEnabled = false
            // Signed with the debug key so a release build can be sideloaded as-is.
            signingConfig = signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    // The web UI is built by `npm run build` in /web into app/src/main/assets/web.
}

dependencies {
    implementation("androidx.core:core-ktx:1.17.0")
    implementation("androidx.webkit:webkit:1.14.0")
}
