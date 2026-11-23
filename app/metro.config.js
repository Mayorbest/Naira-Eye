const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// Let require('./model.tflite') bundle the model as an asset.
config.resolver.assetExts.push('tflite');

module.exports = config;
