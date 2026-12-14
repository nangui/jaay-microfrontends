// Generated from packages/design-tokens/tokens.json by `pnpm tokens:mobile`. Do not edit.

import 'dart:math' as math;

import 'package:flutter/animation.dart';
import 'package:flutter/painting.dart';

abstract final class TokenColor {
  static const paper = Color(0xFFF5F1E8);
  static const card = Color(0xFFFFFDF8);
  static const chip = Color(0xFFF1ECE2);
  static const ink = Color(0xFF1D1B16);
  static const muted = Color(0xFF625C50);
  static const rule = Color(0xFFE6DFD0);
  static const accent = Color(0xFF1F6B4F);
  static const accent2 = Color(0xFF2F8F69);
  static const accentDeep = Color(0xFF173F31);
  static const accentSoft = Color(0xFFDCEBE3);
  static const accentWash = Color(0xFFE9F2EC);
  static const warmWash = Color(0xFFF3E9DC);
  static const danger = Color(0xFFA8432A);
  static const dangerSoft = Color(0xFFF6E2DB);
  static const warn = Color(0xFF80530F);
  static const warnSoft = Color(0xFFF6E7C4);
  static const onAccent = Color(0xFFFFFFFF);
  static const clayGreenHi = Color(0xFF4FB388);
  static const clayMintLo = Color(0xFFA9CDB9);
  static const claySandHi = Color(0xFFFFE8B8);
  static const claySandLo = Color(0xFFDCC28A);
}

abstract final class TokenFont {
  static const display = 'Fraunces';
  static const body = 'IBM Plex Sans';
  static const num = 'IBM Plex Mono';
}

abstract final class TokenFontWeight {
  static const display = FontWeight.w700;
  static const body = FontWeight.w400;
  static const bodyStrong = FontWeight.w600;
  static const num = FontWeight.w500;
}

abstract final class TokenFontSize {
  static const double tXs = 12;
  static const double tSm = 13;
  static const double tMd = 14;
  static const double tLg = 18;
  static const double tXl = 24;
  static const double t2xl = 30;
  static const double t3xl = 44;
  static const double tDisplay = 56;
}

abstract final class TokenSpace {
  static const double s1 = 4;
  static const double s2 = 8;
  static const double s3 = 12;
  static const double s4 = 16;
  static const double s5 = 24;
  static const double s6 = 32;
  static const double s7 = 48;
}

abstract final class TokenRadius {
  static const double rSm = 12;
  static const double rMd = 18;
  static const double rLg = 26;
  static const double rPill = 999;
}

abstract final class TokenSize {
  static const double target = 44;
  static const double ruled = 28;
}

abstract final class TokenShadow {
  static const shadow1 = [
    BoxShadow(color: Color(0x0A1D1B16), offset: Offset(0, 1), blurRadius: 1),
    BoxShadow(color: Color(0x0F1D1B16), offset: Offset(0, 2), blurRadius: 6),
  ];
  static const shadow2 = [
    BoxShadow(color: Color(0x0D1D1B16), offset: Offset(0, 2), blurRadius: 4),
    BoxShadow(color: Color(0x291D1B16), offset: Offset(0, 12), blurRadius: 28, spreadRadius: -6),
  ];
  static const shadowGlow = [
    BoxShadow(color: Color(0x591F6B4F), offset: Offset(0, 0), blurRadius: 0, spreadRadius: 1),
    BoxShadow(color: Color(0x731F6B4F), offset: Offset(0, 10), blurRadius: 30, spreadRadius: -6),
  ];
  // shadowInset: inset shadow, drawn in React Native only.
}

abstract final class TokenGlass {
  static const background = Color(0x9EFFFDF8);
  static const double blur = 22;
}

abstract final class TokenMotion {
  static const pop = Duration(milliseconds: 900);
  static const easePop = Cubic(0.2, 1.4, 0.4, 1);
  static const slide = Duration(milliseconds: 600);
  static const shimmer = Duration(milliseconds: 1400);
  static const pulse = Duration(milliseconds: 1600);
  static const int pulseBeats = 3;
  static const toastDwell = Duration(milliseconds: 4000);
}

abstract final class TokenRadiusDerived {
  static const double screen = 40;
  static const double capsuleRow = 34;
  static const double sheet = 40;
  static const double tileIco = 10;
  static const double band = 20;
  static double inner(double radius, double gap) => math.max(radius - gap, 4.0);
  static double outer(double radius, double gap) => radius + gap;
}
