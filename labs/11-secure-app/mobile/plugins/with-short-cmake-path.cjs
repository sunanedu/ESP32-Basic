const { withAppBuildGradle } = require('expo/config-plugins');

module.exports = function withShortCmakePath(config) {
  return withAppBuildGradle(config, result => {
    const marker = '-DCMAKE_OBJECT_PATH_MAX=240';
    if (!result.modResults.contents.includes(marker)) {
      result.modResults.contents = result.modResults.contents.replace(
        'defaultConfig {',
        'externalNativeBuild { cmake { version "3.31.6" } }\n    defaultConfig {\n        externalNativeBuild { cmake { arguments "' + marker + '" } }',
      );
    }
    return result;
  });
};
