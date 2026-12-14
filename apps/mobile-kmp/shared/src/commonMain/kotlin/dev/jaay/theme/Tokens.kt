// Generated from packages/design-tokens/tokens.json by `pnpm tokens:mobile`. Do not edit.

package dev.jaay.theme

import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

object Tokens {
    /** One layer of a shadow, as in CSS: offset, blur and spread. */
    data class ShadowLayer(val color: Color, val offsetX: Dp, val offsetY: Dp, val blur: Dp, val spread: Dp)

    object Colors {
        val paper = Color(0xFFF5F1E8)
        val card = Color(0xFFFFFDF8)
        val chip = Color(0xFFF1ECE2)
        val ink = Color(0xFF1D1B16)
        val muted = Color(0xFF625C50)
        val rule = Color(0xFFE6DFD0)
        val accent = Color(0xFF1F6B4F)
        val accent2 = Color(0xFF2F8F69)
        val accentDeep = Color(0xFF173F31)
        val accentSoft = Color(0xFFDCEBE3)
        val accentWash = Color(0xFFE9F2EC)
        val warmWash = Color(0xFFF3E9DC)
        val danger = Color(0xFFA8432A)
        val dangerSoft = Color(0xFFF6E2DB)
        val warn = Color(0xFF80530F)
        val warnSoft = Color(0xFFF6E7C4)
        val onAccent = Color(0xFFFFFFFF)
        val clayGreenHi = Color(0xFF4FB388)
        val clayMintLo = Color(0xFFA9CDB9)
        val claySandHi = Color(0xFFFFE8B8)
        val claySandLo = Color(0xFFDCC28A)
    }

    object Fonts {
        const val display = "Fraunces"
        const val body = "IBM Plex Sans"
        const val num = "IBM Plex Mono"
    }

    object FontWeights {
        val display = FontWeight.W700
        val body = FontWeight.W400
        val bodyStrong = FontWeight.W600
        val num = FontWeight.W500
    }

    object FontSize {
        val tXs = 12.sp
        val tSm = 13.sp
        val tMd = 14.sp
        val tLg = 18.sp
        val tXl = 24.sp
        val t2xl = 30.sp
        val t3xl = 44.sp
        val tDisplay = 56.sp
    }

    object Space {
        val s1 = 4.dp
        val s2 = 8.dp
        val s3 = 12.dp
        val s4 = 16.dp
        val s5 = 24.dp
        val s6 = 32.dp
        val s7 = 48.dp
    }

    object Radius {
        val rSm = 12.dp
        val rMd = 18.dp
        val rLg = 26.dp
        val rPill = 999.dp
    }

    object Size {
        val target = 44.dp
        val ruled = 28.dp
    }

    object Shadows {
        val shadow1 = listOf(
            ShadowLayer(Color(0x0A1D1B16), 0.dp, 1.dp, 1.dp, 0.dp),
            ShadowLayer(Color(0x0F1D1B16), 0.dp, 2.dp, 6.dp, 0.dp),
        )
        val shadow2 = listOf(
            ShadowLayer(Color(0x0D1D1B16), 0.dp, 2.dp, 4.dp, 0.dp),
            ShadowLayer(Color(0x291D1B16), 0.dp, 12.dp, 28.dp, (-6).dp),
        )
        val shadowGlow = listOf(
            ShadowLayer(Color(0x591F6B4F), 0.dp, 0.dp, 0.dp, 1.dp),
            ShadowLayer(Color(0x731F6B4F), 0.dp, 10.dp, 30.dp, (-6).dp),
        )
        // shadowInset: inset shadow, drawn in React Native only.
    }

    object Elevations {
        val shadow1 = 2.dp
        val shadow2 = 8.dp
        val shadowGlow = 8.dp
    }

    object Glass {
        val background = Color(0x9EFFFDF8)
        val blur = 22.dp
    }

    object Motion {
        const val popDurationMs = 900
        val easePop = CubicBezierEasing(0.2f, 1.4f, 0.4f, 1f)
        const val slideDurationMs = 600
        const val shimmerDurationMs = 1400
        const val pulseDurationMs = 1600
        const val pulseBeats = 3
        const val toastDwellMs = 4000
    }

    object RadiusDerived {
        val screen = 40.dp
        val capsuleRow = 34.dp
        val sheet = 40.dp
        val tileIco = 10.dp
        val band = 20.dp
        fun inner(radius: Dp, gap: Dp): Dp = maxOf(radius - gap, 4.dp)
        fun outer(radius: Dp, gap: Dp): Dp = radius + gap
    }
}
