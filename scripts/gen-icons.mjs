import fs from 'node:fs';
const full = JSON.parse(fs.readFileSync('node_modules/@iconify-json/solar/icons.json', 'utf8'));
const names = [
  'home-2-bold-duotone', 'home-2-linear',
  'target-bold-duotone', 'target-linear',
  'calendar-bold-duotone', 'calendar-linear',
  'checklist-minimalistic-bold-duotone', 'checklist-minimalistic-linear',
  'flame-bold-duotone', 'flame-linear',
  'case-bold-duotone', 'case-linear',
  'wallet-bold-duotone', 'wallet-linear',
  'book-2-bold-duotone', 'book-2-linear',
  'chart-square-bold-duotone', 'chart-square-linear',
  'settings-bold-duotone', 'settings-linear',
  'bell-bold-duotone', 'bell-linear',
  'sun-2-bold-duotone', 'moon-bold-duotone',
  'widget-5-bold-duotone', 'widget-5-linear',
  'clock-circle-linear', 'repeat-linear', 'chat-round-dots-linear',
  'alt-arrow-right-linear', 'alt-arrow-left-linear', 'alt-arrow-down-linear', 'add-circle-linear',
  'check-circle-bold', 'filter-linear',
  'wheel-bold-duotone', 'coins-bold-duotone', 'wallet-money-bold-duotone',
  'user-bold-duotone', 'lock-keyhole-bold-duotone', 'download-minimalistic-bold-duotone', 'logout-2-bold-duotone',
];
const subset = { prefix: 'solar', width: full.width, height: full.height, icons: {} };
for (const n of names) if (full.icons[n]) subset.icons[n] = full.icons[n];
fs.writeFileSync('src/lib/solar-icons.ts', `import { addCollection } from '@iconify/react';\naddCollection(${JSON.stringify(subset)});\n`);
console.log('Generated', Object.keys(subset.icons).length, 'icons,', fs.statSync('src/lib/solar-icons.ts').size, 'bytes');
