module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    // Needed so 'worklet' functions can run on the camera thread.
    plugins: [['react-native-worklets-core/plugin']],
  };
};
