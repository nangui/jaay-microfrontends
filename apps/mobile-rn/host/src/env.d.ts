// The build-time variables of src/config.ts, replaced in the bundle by Rspack's DefinePlugin.
declare const process: {
  env: {
    JAAY_API_URL?: string;
    JAAY_MODULES_URL?: string;
    JAAY_WEB_URL?: string;
    SENTRY_DSN_MOBILE_RN?: string;
  };
};
