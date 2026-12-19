const { NxAppWebpackPlugin } = require('@nx/webpack/app-plugin');
const { join } = require('path');

module.exports = {
  // Keep Prisma's generated runtime as regular Node modules. Bundling it into
  // the application causes its transaction runtime classes to fail at runtime.
  externals: [({ request }, callback) => {
    if (request === '../../generated/prisma') {
      return callback(null, 'commonjs ./generated/prisma');
    }
    callback();
  }],
  output: {
    path: join(__dirname, 'dist'),
    clean: true,
    ...(process.env.NODE_ENV !== 'production' && {
      devtoolModuleFilenameTemplate: '[absolute-resource-path]',
    }),
  },
  plugins: [
    new NxAppWebpackPlugin({
      target: 'node',
      compiler: 'tsc',
      main: './src/main.ts',
      tsConfig: './tsconfig.app.json',
      assets: ['./src/assets', './src/generated/prisma'],
      optimization: false,
      outputHashing: 'none',
      generatePackageJson: false,
      mergeExternals: true,
      sourceMap: true,
    }),
  ],
};
