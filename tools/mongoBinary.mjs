// Which MongoDB program the local run and the server tests use, on Windows, macOS and Linux.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VERSION = '7.0.24';
/** The program that the old local run already downloaded, on Windows only. */
const OLD_WINDOWS_COPY = path.resolve(root, '..', 'local-run', 'mongodb', `mongod-x64-win32-${VERSION}.exe`);

/**
 * MONGOD (a full path) wins, for a system that MongoDB has no download for. Then the old Windows copy, when it is there.
 * Otherwise the right program for this computer is downloaded once to mongodb/.
 */
export const mongoBinary = () => {
  const own = process.env.MONGOD;
  if (own) return { systemBinary: own, version: VERSION };
  if (process.platform === 'win32' && fs.existsSync(OLD_WINDOWS_COPY))
    return { systemBinary: OLD_WINDOWS_COPY, version: VERSION };
  const download = { version: VERSION, downloadDir: path.join(root, 'mongodb') };
  // MongoDB has no Windows program for ARM; Windows 11 runs the x64 one.
  return process.platform === 'win32' && process.arch === 'arm64' ? { ...download, arch: 'x64' } : download;
};
