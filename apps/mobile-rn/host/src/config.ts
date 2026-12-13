// Build-time configuration. Rspack's DefinePlugin writes these values into the bundle
// (rspack.config.mjs); Jest reads the process environment, unset in tests.
export const config = {
  /** The API, e.g. https://jaay-api.vercel.app. */
  apiUrl: process.env.JAAY_API_URL ?? 'http://localhost:3000',
  /** Where the module remotes are served (plan task 12); empty until then. */
  modulesUrl: process.env.JAAY_MODULES_URL ?? '',
  /** Sentry project of this app; empty sends nothing (CI, local builds without .env.local). */
  sentryDsn: process.env.SENTRY_DSN_MOBILE_RN ?? '',
};
