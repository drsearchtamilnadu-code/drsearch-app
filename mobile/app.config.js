// Two versions of the app from one code base:
//   live (default): "DR.SEARCH", package in.drsearch.app, talks to the live server.
//   test (APP_VARIANT=staging, used by the "staging" EAS build profile): "DR.SEARCH Test",
//   package in.drsearch.app.staging, talks to the test server. Both install side by side on one phone.
const fs = require("fs");
const path = require("path");

const STAGING_API = "https://drsearch-app-staging.onrender.com";

module.exports = ({ config }) => {
  if (process.env.APP_VARIANT !== "staging") return config;

  // Notifications in the test app need the test package added in Firebase. Until that file exists,
  // the test app builds without Firebase and simply cannot receive notifications.
  const stagingFirebase = path.join(__dirname, "google-services.staging.json");
  const android = { ...config.android, package: "in.drsearch.app.staging",
    adaptiveIcon: { ...config.android.adaptiveIcon, backgroundImage: undefined, backgroundColor: "#FF7900" } };
  if (fs.existsSync(stagingFirebase)) android.googleServicesFile = "./google-services.staging.json";
  else delete android.googleServicesFile;

  return {
    ...config,
    name: "DR.SEARCH AI Test",
    scheme: "drsearchtest",
    android,
    extra: { ...config.extra, apiUrl: STAGING_API, variant: "staging" },
  };
};
