# WordPress Developer Handbook: Plugin, Block and Theme Development Guide

The **WordPress Developer Handbook** is a free, open-source WordPress development guide for PHP developers who build plugins and themes for real client sites, covering WordPress 6.6 to 7.2 with modern APIs, copy-paste examples and review checklists. It is written by [Muhammad Asim Saleem](https://www.asimsaleem.dev).

[![CI](https://github.com/asimcreative/wordpress-developer-handbook/actions/workflows/ci.yml/badge.svg)](https://github.com/asimcreative/wordpress-developer-handbook/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE) [![WordPress 6.6 to 7.2](https://img.shields.io/badge/WordPress-6.6%20to%207.2-21759B.svg?logo=wordpress&logoColor=white)](https://developer.wordpress.org/) [![PHP 7.4+](https://img.shields.io/badge/PHP-7.4%2B-777BB4.svg?logo=php&logoColor=white)](https://www.php.net/) [![Chapters: 11](https://img.shields.io/badge/chapters-11-success.svg)](#chapters) [![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

Topics: hooks, custom post types and taxonomies, meta and settings, the REST API, block development with `block.json`, `theme.json` and block themes, security (nonces, escaping, sanitizing), performance, WP-CLI and WooCommerce hooks.

Every chapter ends with a checklist you can use in code review. Every PHP sample in this handbook passes `php -l`, every `block.json` and `theme.json` sample is validated, and every link and anchor is checked automatically (see [Checks](#checks)).

## Table of contents

- [Who this is for](#who-this-is-for)
- [Features](#features)
- [Chapters](#chapters)
- [Quick reference](#quick-reference)
- [How to use this handbook](#how-to-use-this-handbook)
- [Conventions used in the examples](#conventions-used-in-the-examples)
- [Checks](#checks)
- [FAQ](#faq)
- [Contributing](#contributing)
- [License](#license)
- [Author](#author)

## Who this is for

- **PHP and Laravel developers new to WordPress** who want the WordPress way of doing things without reading ten years of outdated tutorials.
- **Theme and plugin developers** moving from classic themes and shortcodes to blocks, `theme.json` and the Site Editor.
- **Freelancers and agencies** who want a shared reference for code review ("see the security checklist").
- **WooCommerce developers** who need HPOS-safe code and checkout changes that work with the block checkout, including stores in Pakistan with PKR prices and cash on delivery.

## Features

- **11 chapters** covering the full plugin and theme workflow, from the plugin header to WooCommerce orders.
- **Current APIs**: `block.json` with `apiVersion` 3, `render.php`, the Interactivity API, block metadata collections, `theme.json` version 3, section styles, script loading strategies and modules, the Additional Checkout Fields API.
- **Security in every example**: capability checks, nonces, sanitizing on input, escaping on output and prepared SQL.
- **Version notes** wherever a feature needs a specific WordPress release, so you know what works on 6.6 and what needs a newer version.
- **Review checklists** at the end of every chapter.
- **Pakistan-ready examples**: PKR formatting, cash on delivery rules, local cities, phone formats and Urdu fonts.
- **Automatically checked samples** with a dependency-free Node.js checker and `php -l`.

## Chapters

| # | Chapter | What you learn |
| --- | --- | --- |
| 1 | [Development Environment and Plugin Structure](docs/01-development-environment-and-plugin-structure.md) | `wp-env` and local stacks, debug constants, the plugin header, `Requires Plugins`, folder structure, prefixes, activation and uninstall |
| 2 | [Hooks: Actions and Filters](docs/02-hooks-actions-and-filters.md) | Actions vs filters, priority and arguments, removing hooks, the request lifecycle, custom hooks, common mistakes |
| 3 | [Custom Post Types and Taxonomies](docs/03-custom-post-types-and-taxonomies.md) | `register_post_type()`, capabilities, taxonomies, editor templates, `WP_Query`, `pre_get_posts`, block templates, rewrite rules |
| 4 | [Metadata, Options and Settings](docs/04-metadata-options-and-settings.md) | `register_post_meta()`, editing meta in the block editor, Block Bindings, meta boxes, options and autoload, the Settings API |
| 5 | [REST API](docs/05-rest-api.md) | Built-in endpoints, `register_rest_route()`, argument schemas, permission callbacks, controllers, authentication, `apiFetch` |
| 6 | [Block Development with block.json](docs/06-block-development-with-block-json.md) | `create-block`, `block.json`, metadata collections, the editor component, dynamic blocks with `render.php`, block supports, the Interactivity API, deprecations |
| 7 | [theme.json and Block Themes](docs/07-theme-json-and-block-themes.md) | `theme.json` version 3, presets and styles, CSS custom properties, block theme structure, templates, patterns, style variations, section styles |
| 8 | [Security: Nonces, Escaping and Sanitizing](docs/08-security-nonces-escaping-and-sanitizing.md) | Capabilities, nonces, sanitizing, escaping, `$wpdb->prepare()` with `%i`, AJAX handlers, uploads, redirects and secrets |
| 9 | [Performance](docs/09-performance.md) | Measuring, efficient queries, transients and the object cache, autoloaded options, `defer` and modules, images, cron, page caching |
| 10 | [WP-CLI](docs/10-wp-cli.md) | Everyday commands, `search-replace` migrations, debugging, custom commands, progress bars and batching, aliases |
| 11 | [WooCommerce Hooks Basics](docs/11-woocommerce-hooks-basics.md) | HPOS and CRUD, product and cart hooks, block and classic checkout fields, cash on delivery rules, order hooks, emails, PKR formatting |

## Quick reference

| Task | Use |
| --- | --- |
| Run code at the right time | `init` for registration, `wp_enqueue_scripts` for assets, `rest_api_init` for routes |
| Register a post type | `register_post_type()` on `init` with `show_in_rest => true` |
| Store data on a post | `register_post_meta()` with a type, default, sanitize callback and `auth_callback` |
| Add an API endpoint | `register_rest_route()` with `permission_callback` and typed `args` |
| Build a block | `npx @wordpress/create-block@latest`, `block.json` with `apiVersion: 3` |
| Render a block in PHP | `render.php` with `get_block_wrapper_attributes()` |
| Define colors, fonts and spacing | `theme.json` version 3 presets |
| Check permissions | `current_user_can( 'edit_post', $id )` |
| Protect a form | `wp_nonce_field()` and `check_admin_referer()` |
| Print user data | `esc_html()`, `esc_attr()`, `esc_url()`, `wp_kses_post()` |
| Query with raw SQL | `$wpdb->prepare()` with `%d`, `%s`, `%f`, `%i` |
| Cache an API response | `get_transient()` / `set_transient()` with an expiry |
| Load a script | `wp_enqueue_script()` with `'strategy' => 'defer'`, only where needed |
| Move a site | `wp search-replace old new --all-tables --precise --dry-run` |
| Read an order | `wc_get_order( $id )`, never `get_post_meta()` |

## How to use this handbook

- **Learning WordPress development:** read the chapters in order. Each one builds on the example plugin from the previous chapters ("Acme Events": events with dates, cities and registrations).
- **Reviewing code:** jump to the checklist at the end of the relevant chapter and go through it item by item.
- **Looking something up:** use the [quick reference](#quick-reference) or the contents list at the top of each chapter.
- **Upgrading an older plugin or theme:** start with [Security](docs/08-security-nonces-escaping-and-sanitizing.md), [Performance](docs/09-performance.md) and the HPOS section of [WooCommerce Hooks Basics](docs/11-woocommerce-hooks-basics.md#hpos-and-the-crud-objects), which catch the most common problems in older code.

## Conventions used in the examples

- The examples use the `acme_` prefix and the `Acme\Events` namespace. Replace them with your own.
- PHP samples run on PHP 7.4 and later, matching the `Requires PHP: 7.4` that most public plugins still declare. Where a feature needs a newer WordPress version, the text says so and the code checks with `function_exists()`.
- Code follows the [WordPress Coding Standards](https://developer.wordpress.org/coding-standards/wordpress-coding-standards/php/): tabs, spaces inside parentheses, Yoda conditions and `array()`.
- Text domains are `acme-events`, `acme-theme` and `acme-store`. Every user-facing string is translatable.
- Domains are `example.com`, phone numbers use the `0300 0000000` placeholder format and no sample contains real personal data.

## Checks

The repository has no dependencies. With Node.js 22 or later and PHP on the `PATH`:

```bash
npm test
```

This runs:

| Script | What it checks |
| --- | --- |
| `scripts/check.mjs` | Required files; every relative link and `#anchor` resolves; code fences are closed; every chapter has a title, an intro, correct Previous / Next navigation, a contents list that matches its sections and a final checklist; the README links every chapter. |
| `scripts/check-json.mjs` | Every JSON sample parses; `block.json` samples use `apiVersion` 3, a namespaced name, a text domain, valid attribute types and `file:./` assets; `theme.json` samples use version 3, complete presets and only reference presets they define. |
| `scripts/lint-php.mjs` | Every PHP sample passes `php -l`, as a file or, for method-only snippets, inside a class. Set `PHP_BINARY` to use another PHP, and `REQUIRE_PHP=1` to fail when PHP is missing. |
| `node --test` | Unit tests for the checker helpers. |

## FAQ

### Which WordPress versions does this cover?

WordPress 6.6 to 7.2. The baseline is 6.6 because it introduced `theme.json` version 3 and section styles. Features from later releases (for example `register_block_template()` in 6.7 or `wp_register_block_types_from_metadata_collection()` in 6.8) are marked with their version.

### Is this for classic themes or block themes?

Both. Plugins work the same way with either. The theme chapter focuses on block themes and `theme.json`, and explains what classic themes can adopt from it.

### Why PHP 7.4 syntax when PHP 8.3 is available?

Public plugins are still installed on hosts with old PHP versions, and most declare `Requires PHP: 7.4`. Writing samples that run there means you can paste them into any plugin. For a private project on PHP 8.3, use enums, readonly properties and constructor promotion freely.

### Does the WooCommerce chapter work with the block checkout?

Yes. It shows the Additional Checkout Fields API for the block checkout and the classic hooks for stores that still use the shortcode checkout, and it points out which hooks only affect the classic one.

### Are the code samples tested?

Every PHP sample is linted with `php -l`, and JSON samples are parsed and validated. Linting proves the syntax is valid, not that the code does what the text says, so test samples in a local site before shipping them. Corrections are welcome.

### Can I use this in my team's onboarding docs or training?

Yes. The handbook is MIT licensed. Keep the copyright notice and a link back to this repository.

## Contributing

Corrections, clearer explanations and new examples are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) for the chapter format and run `npm test` before opening a pull request.

## License

[MIT](LICENSE). Copyright (c) 2026 Muhammad Asim Saleem.

WordPress is a trademark of the WordPress Foundation and WooCommerce is a trademark of Automattic Inc. This handbook is an independent project and is not affiliated with or endorsed by either.

## Author

Built by [Muhammad Asim Saleem](https://www.asimsaleem.dev), a Laravel, PHP and WordPress developer in Karachi, Pakistan.

- More open source work: [github.com/asimcreative](https://github.com/asimcreative)
- Related: [laravel-best-practices](https://github.com/asimcreative/laravel-best-practices), [wp-hardening](https://github.com/asimcreative/wp-hardening), [shopify-developer-handbook](https://github.com/asimcreative/shopify-developer-handbook)
