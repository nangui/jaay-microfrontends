plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "dev.jaay.spike"
    compileSdk = 37
    compileSdkMinor = 1
    defaultConfig {
        applicationId = "dev.jaay.spike"
        minSdk = 24
        targetSdk = 37
        versionCode = 1
        versionName = "0.1"
    }
    buildFeatures { compose = true }
    dynamicFeatures += setOf(":credit")
}

dependencies {
    implementation(platform("androidx.compose:compose-bom:2026.12.00"))
    implementation("androidx.compose.material3:material3")
    implementation("androidx.activity:activity-compose:1.13.0")
    api("com.google.android.play:feature-delivery-ktx:2.1.0")
}
