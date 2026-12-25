import { defineConfig } from 'astro/config';

// Only in the local preview: lets the local editor (npm run edit) see what was clicked
const editor = {
  name: 'editor',
  hooks: { 'astro:config:setup': ({ command, injectScript }) => { if (command === 'dev') injectScript('page', "import '/editor/page.ts';"); } }
};

export default defineConfig({
  integrations: [editor],
  devToolbar: { enabled: false },
  site: process.env.SITE_URL || 'https://danielmaciejpytel.github.io',
  trailingSlash: 'always',
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' }
});
