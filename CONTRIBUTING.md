# Contributing to LevelCraft

Thanks for helping! A few rules keep the project easy to maintain.

1. **Read [AGENTS.md](AGENTS.md)** (architecture rules, directory layout, conventions) and
   [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) (data model and design decisions). They
   apply to humans and AI coding agents alike.
2. **Keep logic pure and tested.** Geometry, model operations, validation and file
   handling live in `src/core/` or plain `*.ts` files in a feature, each with a
   `*.test.ts` next to it. React components only wire things together.
3. **Keep the data engine-agnostic.** No engine-specific fields in the core model; use the
   `properties` bag. Breaking changes to the project file bump `SCHEMA_VERSION` and add a
   migration plus a test (`src/core/model/serialization.ts`).
4. **Translate every visible string** in `src/i18n/locales/en.ts` and `ja.ts`.
5. **No new runtime dependencies** without a clear reason stated in the pull request.
6. **Before opening a pull request**, run:

   ```bash
   npm run check      # typecheck + unit tests + build
   npm run test:e2e   # end-to-end tests
   ```

   Both also run in CI (`.github/workflows/ci.yml`).

By contributing you agree that your contributions are licensed under the
[MIT License](LICENSE).
