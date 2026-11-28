// Metro watches the whole monorepo; keep it out of Python services, venvs and data.
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);
const root = path.resolve(__dirname, '../..');
const escape = (p) => p.replace(/[\\/]/g, '[\\\\/]').replace(/\./g, '\\.');

const blocked = [
  path.join(root, 'services'),
  path.join(root, '.data'),
  path.join(root, 'docs'),
].map((p) => new RegExp(`^${escape(p)}([\\\\/].*)?$`));

config.resolver.blockList = [
  ...(Array.isArray(config.resolver.blockList) ? config.resolver.blockList : [config.resolver.blockList].filter(Boolean)),
  ...blocked,
  /[\\/]\.venv[\\/].*/,
];

// Shared packages (packages/*) must use the app's single copy of these, never their own.
const singletons = new Set([
  'react',
  'react-dom',
  'react-native',
  'react-native-web',
  'react-native-safe-area-context',
  'react-native-svg',
]);
const appOrigin = path.join(__dirname, 'package.json');
const upstream = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const name = moduleName.startsWith('@')
    ? moduleName.split('/').slice(0, 2).join('/')
    : moduleName.split('/')[0];
  const ctx = singletons.has(name) ? { ...context, originModulePath: appOrigin } : context;
  return upstream ? upstream(ctx, moduleName, platform) : ctx.resolveRequest(ctx, moduleName, platform);
};

module.exports = config;
