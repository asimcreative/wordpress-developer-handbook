# Changelog

All notable changes to this project are documented in this file. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## Unreleased

Nothing yet.

## 1.0.0 - 2026-12-16

### Added

- 11 chapters for WordPress 6.6 to 7.2: development environment and plugin structure, hooks, custom post types and taxonomies, metadata, options and settings, the REST API, block development with `block.json`, `theme.json` and block themes, security, performance, WP-CLI and WooCommerce hooks.
- A review checklist at the end of every chapter.
- README with a chapter table, a quick reference and an FAQ.
- `scripts/check.mjs`: required files, relative links and heading anchors, closed code fences, chapter structure and navigation.
- `scripts/check-json.mjs`: JSON samples must parse; `block.json` and `theme.json` samples are validated against the rules the handbook teaches.
- `scripts/lint-php.mjs`: runs `php -l` on every PHP sample.
- Unit tests for the checker helpers (`node --test`).
- Contributing guide.
