// Opens an address in the default browser, on Windows, macOS and Linux.
import { spawn } from 'node:child_process';

/** The program that opens an address on each system. The empty text is the window title that `start` expects. */
export const openCommand = (url, platform = process.platform) => {
  if (platform === 'win32') return ['cmd', ['/c', 'start', '', url]];
  if (platform === 'darwin') return ['open', [url]];
  return ['xdg-open', [url]];
};

/** Never stops the caller: a computer without a browser or without the program only gets a message. */
export const openBrowser = (url) => {
  const [command, args] = openCommand(url);
  // Detached outside Windows, so that Ctrl+C here does not close a browser that was opened by it.
  const child = spawn(command, args, { stdio: 'ignore', detached: process.platform !== 'win32' });
  child.once('error', () => console.log(`Could not open a browser. Open ${url} yourself.`));
  child.unref();
};
