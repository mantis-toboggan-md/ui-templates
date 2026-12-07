const path = require('path'); // eslint-disable-line @typescript-eslint/no-var-requires
const config = require('@rancher/shell/vue.config'); // eslint-disable-line @typescript-eslint/no-var-requires

const appConfig = config(__dirname, {
  excludes: [],
  // excludes: ['fleet', 'example']
});

const shellConfigureWebpack = appConfig.configureWebpack;

// with a yarn-linked shell, @components resolves into the dashboard repo and loads its own @codemirror copy  
// codemirror rejects extensions made by a second copy, so both resolve to this repo's copy  
appConfig.configureWebpack = (webpackConfig) => {
  shellConfigureWebpack(webpackConfig);
  webpackConfig.resolve.alias['@codemirror'] = path.join(__dirname, 'node_modules', '@codemirror');
  webpackConfig.resolve.alias['@lezer'] = path.join(__dirname, 'node_modules', '@lezer');

  // with resolve.symlinks false, linked shell files keep their node_modules/@rancher/shell path  
  // the shell ignores /node_modules/ when watching, so shell edits would need a dev server restart  
  // webpack also caches managed paths by package version, so the linked shell is left out of them  
  webpackConfig.watchOptions = {
    ...(webpackConfig.watchOptions || {}),
    ignored:        /node_modules\/(?!@rancher\/shell\/)|dist-pkg|scripts\/standalone/,
    // the linked shell is a symlink; its changes are reported under the target path  
    followSymlinks: true
  };
  webpackConfig.snapshot = {
    ...(webpackConfig.snapshot || {}),
    managedPaths: [/^(.+?[\\/]node_modules[\\/])(?!@rancher[\\/]shell)/]
  };
};

module.exports = appConfig;
