import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';
import { brand } from './src/app/brand.ts';

// Generates the PWA icons in public/ from public/icon.svg. Run `npm run icons` after
// changing the SVG, then commit the PNGs (generated once, not on every build).
export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    // Maskable and Apple icons get padded; fill the padding with the brand colour so
    // Android's circle/squircle masks don't show white corners.
    maskable: { ...minimal2023Preset.maskable, resizeOptions: { background: brand.themeColor } },
    apple: { ...minimal2023Preset.apple, resizeOptions: { background: brand.themeColor } },
  },
  images: ['public/icon.svg'],
});
