# Contributing

1. Run `npm install`.
2. To build straight into a test vault, put the vault's full path in a file called `.vault-path`. It isn't committed. Without it, `main.js` is built in this folder.
3. Run `npm run dev` to rebuild on every change, or `npm run build` for a production build. The Hot Reload plugin picks up changes once Seasonal Notes is enabled.
4. Run `npm test` and `npm run lint` to check your work.

## Screenshots

On a Mac, run `npm run build` and then `npm run screenshots` to retake the pictures in `docs/images`. This starts a separate copy of Obsidian with a temporary, made-up vault, so your own vaults and settings aren't used. An Obsidian window opens for a few seconds.
