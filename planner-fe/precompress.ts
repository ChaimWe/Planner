import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, constants, gzip } from 'node:zlib';
import type { Plugin } from 'vite';

const TEXT = /\.(js|css|svg)$/;
/** Smaller files gain nothing. The server uses the same number for its answers. */
const WORTH_IT = 1024;

/** After the build, writes a .br and a .gz copy beside every big text file in assets/. The server sends them
 *  (planner-be/src/middlewares/compress.ts), so nothing is compressed again for every visitor. */
export const precompress = (): Plugin => {
  let folder = '';
  return {
    name: 'planner-precompress',
    apply: 'build',
    configResolved(config) {
      folder = path.resolve(config.root, config.build.outDir, config.build.assetsDir);
    },
    async closeBundle() {
      const names = (await readdir(folder)).filter((n) => TEXT.test(n));
      await Promise.all(
        names.map(async (name) => {
          const file = path.join(folder, name);
          const text = await readFile(file);
          if (text.length < WORTH_IT) return;
          const [br, gz] = await Promise.all([
            promisify(brotliCompress)(text, { params: { [constants.BROTLI_PARAM_SIZE_HINT]: text.length } }),
            promisify(gzip)(text, { level: 9 }),
          ]);
          await Promise.all([writeFile(`${file}.br`, br), writeFile(`${file}.gz`, gz)]);
        }),
      );
    },
  };
};
