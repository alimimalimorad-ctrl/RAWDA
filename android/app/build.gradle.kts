plugins {
    id("com.android.application")
}

val signingStorePath = System.getenv("ANDROID_KEYSTORE_PATH")
val hasReleaseSigning = !signingStorePath.isNullOrBlank()

android {
    namespace = "com.rawda.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.rawda.app"
        minSdk = 23
        targetSdk = 35
        versionCode = 1
        versionName = "0.9.1"
    }

    if (hasReleaseSigning) {
        signingConfigs {
            create("release") {
                storeFile = file(signingStorePath!!)
                storePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("ANDROID_KEY_ALIAS") ?: "rawda"
                keyPassword = System.getenv("ANDROID_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            if (hasReleaseSigning) {
                signingConfig = signingConfigs.getByName("release")
            }
            isMinifyEnabled = false
        }
    }
}

dependencies {
    implementation("androidx.browser:browser:1.8.0")
}
