/**
 * The notification service extension: iOS runs it for a moment when a push
 * arrives, so it can decrypt the message before anything is shown.
 *
 * @type {import('@bacons/apple-targets/app.plugin').ConfigFunction}
 */
module.exports = config => {
  const bundleIdentifier = `${config.ios.bundleIdentifier}.push`;
  return {
    type: 'notification-service',
    name: 'ThrivePush',
    bundleIdentifier,
    deploymentTarget: '16.4',
    entitlements: {
      // Where the app leaves the decryption key. See app.config.ts.
      'keychain-access-groups': [`${config.ios.appleTeamId}.${bundleIdentifier}`],
    },
  };
};
