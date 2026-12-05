# Contributing

Open an issue to agree on the change before you start, unless it is a small fix. Keep one change per branch and pull request.

## Requirements

- Node 26 (Active LTS)
- npm

## Setup

```sh
npm ci            # install dependencies and git hooks
npm run dev       # run in Chrome with live reload (npm run dev:firefox for Firefox)
npm run check     # format check, lint, typecheck and tests with coverage
npm run test:e2e  # build, then test the background, popup and prompt rescue in Chromium (once: npx playwright install chromium)
```

The pre-commit hook checks formatting, lint and types. The pre-push hook runs the tests.

On a Flatpak or Snap Firefox, load the zip from `npm run zip:firefox` instead of the `.output/firefox-mv3` folder, because the sandbox does not expose the folder's other files.

## Branches

Branch from an up-to-date `main` and name the branch `type/short-description`, using `feat/`, `fix/`, `chore/`, `ci/` or `docs/`. For example: `fix/claude-prompt-box`.

## Commits

Use [Conventional Commits](https://www.conventionalcommits.org/) in English, lower case and imperative, such as `feat(popup): show incident title`. Keep commits small and focused. Signed commits are welcome.

Do not add AI attribution lines such as "Co-Authored-By" or "Generated with" to commits or pull requests.

## Pull requests

CI runs `npm run check`, builds and zips the Chrome and Firefox extensions, checks each built manifest against the expected permissions, lints the Firefox build with `web-ext`, tests the background and popup in Chromium and saves popup screenshots, scans the code with CodeQL and reviews new dependencies for known vulnerabilities. It also checks that the pull request title follows Conventional Commits.

Use a Conventional Commits title; it becomes the commit message when the pull request is squash merged. Before you open a pull request, check that:

- Tests cover the change and pass, and coverage does not drop.
- Any new permission, network request or dependency is justified in the description. Dependencies use exact versions.
- The README, PRIVACY.md and other docs match the change.

By contributing, you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md) and that your contribution is licensed under [GPL-3.0](LICENSE).
