// iOS paketi için web dosyalarını www/ klasörüne toplar. Tarayıcı sürümü derleme istemez.
import { cpSync, rmSync } from 'node:fs';

const WEB_FILES = ['index.html', 'manifest.webmanifest', 'sw.js', 'icon.svg', 'css', 'js', 'icons'];

rmSync('www', { recursive: true, force: true });
for (const path of WEB_FILES) {
  cpSync(path, `www/${path}`, { recursive: true, filter: (source) => !source.includes('ios-') });
}
