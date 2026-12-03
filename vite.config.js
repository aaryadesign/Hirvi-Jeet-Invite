// Each version of the invitation (see src/version.js) gets its own copy of the page, so the link
// preview in WhatsApp, iMessage and the like shows that version's picture and words. Chat apps read
// the page without running it, so this has to be in the HTML itself.
import { defineConfig } from 'vite';
import fs from 'node:fs';

const SITE = 'https://hirvi-jeet-invite.vercel.app';
const VERSIONS = {
  reception: {
    title: 'Hirvi & Jeet · Reception Invitation',
    text: 'Together with their families, Hirvi & Jeet invites you to their wedding reception · Tuesday, 26 January 2027, 12:30 PM · Varay Grande, Ujjain',
    alt: 'Hirvi & Jeet invites you to their wedding reception',
  },
  evening: {
    title: 'Hirvi & Jeet · Sangeet, Reception & Pheras',
    text: 'Together with their families, Hirvi & Jeet invites you to the Sangeet, Reception & Pheras · 25 & 26 January 2027 · Varay Grande, Ujjain',
    alt: 'Hirvi & Jeet invites you to the Sangeet, Reception & Pheras',
  },
};

const tags = (name, v) => `<!-- link-preview -->
  <title>${v.title}</title>
  <meta name="description" content="${v.text}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Hirvi & Jeet" />
  <meta property="og:url" content="${SITE}/${name}" />
  <meta property="og:title" content="${v.title}" />
  <meta property="og:description" content="${v.text}" />
  <meta property="og:image" content="${SITE}/og/${name}.jpg?v=3" />
  <meta property="og:image:type" content="image/jpeg" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="${v.alt}" />
  <meta name="twitter:card" content="summary_large_image" />
  <!-- /link-preview -->`;

export default defineConfig({
  plugins: [{
    name: 'version-link-previews',
    apply: 'build',
    closeBundle() {
      const html = fs.readFileSync('dist/index.html', 'utf8');
      const block = /<!-- link-preview[\s\S]*?<!-- \/link-preview -->/;
      if (!block.test(html)) throw new Error('link-preview block missing from index.html');
      for (const [name, v] of Object.entries(VERSIONS)) fs.writeFileSync(`dist/${name}.html`, html.replace(block, tags(name, v)));
    },
  }],
});
