# 0005 · KMP: Play Feature Delivery tested without Google Play

*2026-12-11 · Accepted · spike 4*

## Context

The KMP + Compose app must show a module installed on demand. The lab has no Google Play account: delivery has to be shown locally.

## Decision

- Android: a base module and one feature module per paid module (`com.android.dynamic-feature`, `dist:on-demand` delivery). Shared code lives in a Kotlin Multiplatform library.
- The base requests the module with `SplitInstallManager` (`feature-delivery-ktx` 2.1) and opens it once installed; `SplitCompat` makes its code available right away.
- Demo with `bundletool build-apks --local-testing` then `bundletool install-apks`: the library switches by itself to a fake manager that installs from the device's storage.
- iOS: no on-demand delivery; modules ship with the app and are activated by the API.
- Reference versions: Gradle 9.6, Android Gradle Plugin 9.5, Kotlin 2.5, Compose BOM 2026.12, compileSdk 37.1.

## Consequences

- Checked on the Android emulator: the module is absent at first, installed on demand, its Compose screen opens, and it is still there after a restart.
- Local testing emulates neither module uninstall nor deferred install: the article will say so.
- With targetSdk 35 and above, Android draws under the system bars: each screen handles its insets (`safeDrawingPadding()`).
- Each module's title (`dist:title`) is a string resource of the base module.

## Alternatives considered

- **Shipping every module up front on Android too** (as on iOS): simpler, but it does not show on-demand delivery, which is what this stack brings to the lab.
