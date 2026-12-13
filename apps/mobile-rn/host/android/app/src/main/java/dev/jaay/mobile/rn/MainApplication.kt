package dev.jaay.mobile.rn

import android.app.Application
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.common.assets.ReactFontManager
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost

class MainApplication : Application(), ReactApplication {

  override val reactHost: ReactHost by lazy {
    getDefaultReactHost(
      context = applicationContext,
      packageList =
        PackageList(this).packages.apply {
          // Packages that cannot be autolinked yet can be added manually here, for example:
          // add(MyReactNativePackage())
        },
    )
  }

  override fun onCreate() {
    super.onCreate()
    // The theme's families (src/theme/tokens.ts) with their weights, from res/font XML families:
    // files in assets/fonts give React Native one regular and one bold face only, not 500 or 600.
    val fonts = ReactFontManager.getInstance()
    fonts.addCustomFont(this, "Fraunces", R.font.fraunces)
    fonts.addCustomFont(this, "IBM Plex Sans", R.font.ibm_plex_sans)
    fonts.addCustomFont(this, "IBM Plex Mono", R.font.ibm_plex_mono)
    loadReactNative(this)
  }
}
