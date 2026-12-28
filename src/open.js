// Open a folder, file or URL with the operating system's default app.
import { spawn } from 'node:child_process';

export function openExternal(target) {
  const [cmd, args] =
    process.platform === 'darwin' ? ['open', [target]]
    : process.platform === 'win32' ? ['explorer', [target]]
    : ['xdg-open', [target]];
  // No shell: the target is passed as a single argument, never interpreted.
  spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
}
