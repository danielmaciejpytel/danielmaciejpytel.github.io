# Portfolio site

Daniel Maciej Pytel's project site, in English (`/`) and Polish (`/pl/`): https://danielmaciejpytel.github.io

Static, built with Astro. Every push to `main` builds and publishes it (`.github/workflows/deploy.yml`).

```
npm install
npm run dev      # preview at http://localhost:4321
npm run edit     # local editor at http://localhost:4322, or double-click editor.cmd
npm run fetch    # fresh versions, dates and downloads from GitHub and Nexus Mods
npm run build    # finished site in dist/
```

- Projects: `data/projects.json`, their order is the order on the page. Site texts, links and slides: `data/site.json`. Images: `src/assets/projects/`.
- `data/stats.json` is generated and keeps the last good numbers if a service is down.
- Only public repositories belong here.

## Editor

`editor/` is one editor with two ways to save:

- On the site, at `/edytor/`. It needs a fine-grained GitHub key for this repository with Contents: Read and write. Changes wait in the browser until they are published as one commit. The key stays in the browser and is sent only to `api.github.com`.
- On the computer (`npm run edit`). It changes the files here, a push publishes them. Older copies of the data are in `data/history/`.

The marks on the page (`data-edit`, `data-live`, `data-name`) tell the editor what is where.
