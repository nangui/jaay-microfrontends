plugins {
    id("org.jetbrains.kotlin.multiplatform")
    id("com.android.kotlin.multiplatform.library")
}

kotlin {
    android {
        namespace = "dev.jaay.spike.shared"
        compileSdk = 37
        minSdk = 24
    }
}
