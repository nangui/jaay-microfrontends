plugins {
    id("com.android.dynamic-feature")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "dev.jaay.spike.credit"
    compileSdk = 37
    compileSdkMinor = 1
    defaultConfig { minSdk = 24 }
    buildFeatures { compose = true }
}

dependencies {
    implementation(project(":app"))
    implementation(project(":shared"))
    implementation(platform("androidx.compose:compose-bom:2026.12.00"))
    implementation("androidx.compose.material3:material3")
    implementation("androidx.activity:activity-compose:1.13.0")
}
