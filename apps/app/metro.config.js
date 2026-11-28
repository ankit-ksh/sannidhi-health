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

module.exports = config;
