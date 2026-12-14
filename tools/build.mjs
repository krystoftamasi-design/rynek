import { copyFile, mkdir, readdir } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const dist = new URL('dist/', root);
const graphics = 'assets/web-hotvo/';
await mkdir(new URL(graphics, dist), { recursive: true });
const images = await readdir(new URL(graphics, root));
await Promise.all([
  'index.html', 'favicon.svg', 'web-hotvo.css', 'navigation.js', 'welcome-depth.js', 'reservation-plan.js', 'assets/gambetta.ttf', 'assets/satoshi.ttf', 'assets/Nohemi-VF.ttf', 'assets/logo.png',
  ...images.filter(name => /\.(webp|png|svg|woff2)$/.test(name)).map(name => graphics + name),
].map(file => copyFile(new URL(file, root), new URL(file, dist))));
