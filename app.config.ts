import { ExpoConfig, ConfigContext } from "expo/config";

const IS_DEV = process.env.APP_VARIANT === "development";
const IS_PREVIEW = process.env.APP_VARIANT === "preview";

const getUniqueIdentifier = () => {
  if (IS_DEV) return "com.galaxia.thrive.dev";
  if (IS_PREVIEW) return "com.galaxia.thrive.preview";
  return "com.galaxia.thrive";
};

const getAppName = () => {
  if (IS_DEV) return "Thrive (Dev)";
  if (IS_PREVIEW) return "Thrive (Preview)";
  return "Thrive";
};

/**
 * A keychain group shared with the notification extension, which reads the
 * decryption key from it. It is named after the extension; see targets/push.
 */
const getPushKeychainGroup = (teamId?: string) => `${teamId}.${getUniqueIdentifier()}.push`;

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: getAppName(),
  slug: "Thrive",
  ios: {
    ...config.ios,
    bundleIdentifier: getUniqueIdentifier(),
    // EAS keeps the build number and sets it on the app itself, but not on the
    // notification extension, which takes it from here. Apple requires the two
    // to match. Only set while building; undefined otherwise.
    buildNumber: process.env.EAS_BUILD_IOS_BUILD_NUMBER || undefined,
    entitlements: {
      ...config.ios?.entitlements,
      "keychain-access-groups": [
        // New items go to the first group listed. Keeping the app's own there
        // leaves the sign-in details where they have always been.
        `${config.ios?.appleTeamId}.${getUniqueIdentifier()}`,
        getPushKeychainGroup(config.ios?.appleTeamId),
      ],
    },
    infoPlist: {
      ...config.ios?.infoPlist,
      ThrivePushKeychainGroup: getPushKeychainGroup(config.ios?.appleTeamId),
    },
  },
  android: {
    ...config.android,
    package: getUniqueIdentifier(),
  },
});
