# Changelog

All notable changes to this project are documented in this file. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## 1.0.1 - 2026-12-21

### Fixed

- WooCommerce chapter: the classic checkout example no longer saves `billing_landmark` by hand (WooCommerce already stores `billing_` and `shipping_` fields as `_billing_landmark` order meta and customer meta); it now shows the save hook for a field that really needs one, an order-notes gift message.
- REST API chapter: it said a custom `validate_callback` replaces the schema validation. It does not; a custom `sanitize_callback` does. The first example had exactly that problem, so `?city[]=a` ended in a PHP fatal error; it validates the type now. A table shows which combination of callbacks keeps the schema checks. The "not enough seats" example no longer sets status `409`, because WordPress answers every failed validation with `400`.
- Dates in the samples follow the site's timezone. The event list and the block sample printed the day before on sites west of UTC (`wp_date()` with `strtotime()`), the countdown read `18:00` as UTC, and "today" in the upcoming events query was the UTC day. The sample sanitizer also refuses impossible dates such as `2026-02-31`, which were saved as `2026-03-03`.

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
