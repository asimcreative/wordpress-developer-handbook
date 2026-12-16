# Contributing

Thanks for helping improve the WordPress Developer Handbook. Corrections, clearer explanations, version notes and new examples are all welcome.

## Before you start

- Check the [WordPress Developer Resources](https://developer.wordpress.org/) and the [Make WordPress Core](https://make.wordpress.org/core/) dev notes for anything that depends on WordPress behaviour. If a feature changed in a release, link the dev note in your pull request.
- For a new chapter or a large change, open an issue first so we can agree on scope.

## Writing style

- Plain, direct English. Short sentences. Explain why, not only how.
- Modern APIs first: blocks with `block.json`, `theme.json` version 3, the REST API, HPOS-safe WooCommerce code. Mention older approaches only to say when to move away from them.
- Mark features that need a newer WordPress than 6.6 with the version, and guard them with `function_exists()` in code.
- Every sample follows the security rules from chapter 8: capability checks, nonces, sanitize on input, escape on output, prepared SQL.
- Use the `acme_` prefix, the `Acme\Events` namespace and the `acme-events` text domain.
- Use placeholder data: `example.com` domains, `0300 0000000` for phone numbers, no real customer or personal data.

## Chapter structure

Every chapter in `docs/` follows the same layout, and `npm test` enforces it:

1. `# Title` on the first line.
2. An intro paragraph (at least 25 words).
3. The navigation line: `[Back to the handbook](../README.md#chapters) | Previous: [Title](file.md) | Next: [Title](file.md)`.
4. `## Contents` with a link to every `##` section, in order.
5. The content sections.
6. `## Checklist` as the last section, with at least three `- [ ]` items.

If you add a chapter, number it, add it to the README chapter table and update the Previous / Next links of its neighbours.

## Code samples

Tag every fenced block with its language (`php`, `js`, `json`, `bash`, `html`, `css`, `yaml`, `text`).

- `php`: must pass `php -l`. Write samples that also run on PHP 7.4 (no `match`, enums, named arguments, constructor promotion or union types), because public plugins still support it. Follow the WordPress Coding Standards: tabs, spaces inside parentheses, `array()`.
- `json`: must parse. `block.json` samples need `apiVersion` 3, a namespaced name, a title and a text domain; `theme.json` samples need version 3 and complete presets.
- Prefix global names in examples, including in "bad" examples, so nobody copies an unprefixed function by accident.

## Running the checks

```bash
npm test
```

Node.js 22 or later and PHP (any version from 7.4; 8.3 lints faster) are required. There are no dependencies to install.

## Pull requests

- One topic per pull request.
- Run `npm test` and make sure it passes.
- Describe what you changed and why, with a link to the source for any behaviour change.
- Add an entry under "Unreleased" in [CHANGELOG.md](CHANGELOG.md).

By contributing you agree that your contribution is licensed under the [MIT License](LICENSE).
