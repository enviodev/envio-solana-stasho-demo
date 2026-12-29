# Stasho on Solana, by Envio

Is this site the one its owner signed? [Stasho](https://stasho.xyz) hosts sites whose builds are signed on Solana. This demo reads those records with [Envio](https://envio.dev) and compares them, in your browser, with what the site serves right now.

**[Open the demo](https://enviodev.github.io/envio-solana-stasho-demo/)**

- **Check a site:** its newest signed build on Solana, beside what DNS names and what the site serves.
- **See how fast it is:** how long deploys take to go live, and to be proved on Solana. Deploy times come from Stasho's own [public records](https://docs.stasho.xyz/reference/records-api.html).
- **Open any earlier build:** every signed build is still there, by its fingerprint.
- **Watch it live:** signed builds and the states of Stasho's logs, as they land on Solana.
- **Find a record:** by hash, commit or transaction, however old it is.

Four months of Solana take under 20 seconds to index from scratch.

## How it works

Stasho has no program of its own. It writes text to Solana's Memo program, and every record starts with `stasho-`. The indexer asks HyperSync for memos by their first eight letters, so nothing else is downloaded. Anyone can write the same text, so a record counts only if Stasho's key paid for it, and a build only if the domain's own key signed it.

| Folder | What it is |
| --- | --- |
| `indexer` | [HyperIndex](https://docs.envio.dev/docs/HyperIndex/solana) config, schema and handlers, about 200 lines |
| `dashboard` | The page, a static site |

## Run it

The indexer needs Node.js 22, pnpm, Docker and an [Envio API token](https://envio.dev/app/api-tokens) in `ENVIO_API_TOKEN`.

```bash
cd indexer && pnpm install && pnpm dev
```

```bash
cd dashboard && pnpm install && VITE_GRAPHQL_URL=http://localhost:8080/v1/graphql pnpm dev
```

Independent demo by Envio, from public Solana data. Not affiliated with, sponsored or endorsed by Stasho.
