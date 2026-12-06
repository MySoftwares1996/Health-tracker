// Learn more: https://docs.expo.dev/guides/customizing-metro
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// pdf-lib (used by the doctor report PDF) imports tslib. Metro picks tslib's "modules" wrapper, whose default import
// of the CommonJS build is undefined there ("Cannot destructure property '__extends' of 'tslib.default'").
// tslib.es6.js is the same helpers as plain ES exports.
const tslibEs6 = path.join(__dirname, 'node_modules/tslib/tslib.es6.js');
const upstream = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'tslib') return { type: 'sourceFile', filePath: tslibEs6 };
  return (upstream || context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
