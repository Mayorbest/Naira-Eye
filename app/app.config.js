// Release builds for judges/testers: OFFLINE_RELEASE=1 strips the INTERNET
// permission, so Android itself guarantees the app can't go online.
// Dev builds keep it because the dev client talks to Metro over the network.
module.exports = ({ config }) => {
  if (process.env.OFFLINE_RELEASE === '1') {
    config.android.blockedPermissions = [
      ...(config.android.blockedPermissions ?? []),
      'android.permission.INTERNET',
    ];
  }
  return config;
};
