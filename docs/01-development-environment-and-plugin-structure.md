# Development Environment and Plugin Structure

Good WordPress code starts with a predictable setup: a local site you can break without fear, debugging switched on, and a plugin layout that keeps the main file small and every other file in an obvious place. This chapter covers the local environment, the plugin header WordPress reads, a folder structure that scales, loading files safely and the activation, deactivation and uninstall lifecycle.

[Back to the handbook](../README.md#chapters) | Next: [Hooks: Actions and Filters](02-hooks-actions-and-filters.md)

## Contents

- [Local environment options](#local-environment-options)
- [Debugging constants in wp-config.php](#debugging-constants-in-wp-configphp)
- [The plugin header](#the-plugin-header)
- [A plugin folder structure that scales](#a-plugin-folder-structure-that-scales)
- [The main plugin file](#the-main-plugin-file)
- [Prefixes and namespaces](#prefixes-and-namespaces)
- [Activation, deactivation and uninstall](#activation-deactivation-and-uninstall)
- [Plugin or theme: where code belongs](#plugin-or-theme-where-code-belongs)
- [Checklist](#checklist)

## Local environment options

Any stack that runs PHP and MySQL or MariaDB works. Pick one and use it for every project so your muscle memory carries over.

| Tool | Good for | Notes |
| --- | --- | --- |
| [`@wordpress/env`](https://developer.wordpress.org/block-editor/reference-guides/packages/packages-env/) (`wp-env`) | Plugin and block development, CI | Docker based. One `.wp-env.json` file describes the WordPress version, PHP version, plugins and themes. |
| Laragon, XAMPP, MAMP | Windows and macOS developers who prefer a native stack | Fast, no Docker. Use a virtual host such as `my-site.test`. |
| LocalWP | Quick sites, client demos | GUI, one click SSL and Mailpit for email. |
| DDEV, Lando | Teams that already use Docker | Same config in every machine and in CI. |

A minimal `.wp-env.json` for a plugin repository:

```json
{
  "core": "WordPress/WordPress#6.8",
  "phpVersion": "8.3",
  "plugins": [ "." ],
  "config": {
    "WP_DEBUG": true,
    "SCRIPT_DEBUG": true
  }
}
```

```bash
npm install -g @wordpress/env
wp-env start            # http://localhost:8888, user admin / password
wp-env run cli wp plugin list
wp-env stop
```

Test against the oldest WordPress and PHP versions you claim to support as well as the newest. If your plugin says `Requires at least: 6.6` and `Requires PHP: 7.4`, run it once on that combination before every release.

## Debugging constants in wp-config.php

Turn on debugging in every local and staging site. Never leave `WP_DEBUG_DISPLAY` on in production.

```php
<?php
// wp-config.php (local and staging only).
define( 'WP_DEBUG', true );          // Report notices, warnings and deprecations.
define( 'WP_DEBUG_LOG', true );      // Write them to wp-content/debug.log.
define( 'WP_DEBUG_DISPLAY', false ); // Do not print errors into the page HTML.
define( 'SCRIPT_DEBUG', true );      // Load unminified core CSS and JavaScript.
define( 'SAVEQUERIES', true );       // Keep every query in $wpdb->queries (slow, local only).
define( 'WP_ENVIRONMENT_TYPE', 'local' );
```

`WP_DEBUG_LOG` also accepts a path, which keeps the log out of the public `wp-content` folder:

```php
<?php
define( 'WP_DEBUG_LOG', dirname( __DIR__ ) . '/logs/wp-debug.log' );
```

Use `wp_get_environment_type()` instead of checking domain names when code must behave differently on local, staging and production:

```php
<?php
if ( 'production' !== wp_get_environment_type() ) {
	add_filter( 'wp_mail', 'acme_redirect_mail_to_developer' );
}

function acme_redirect_mail_to_developer( array $args ): array {
	$args['to'] = 'dev@example.com';
	return $args;
}
```

Install the [Query Monitor](https://wordpress.org/plugins/query-monitor/) plugin on local sites. It shows slow and duplicate queries, hooks fired on the page, HTTP API calls, PHP errors and enqueued assets. Most performance and "why does this run twice" questions are answered in its panels.

## The plugin header

WordPress identifies a plugin by a comment block at the top of one PHP file in the plugin folder. Only `Plugin Name` is required, but a complete header saves your users trouble.

```php
<?php
/**
 * Plugin Name:       Acme Events
 * Plugin URI:        https://example.com/acme-events
 * Description:       Event listings with a block, a REST endpoint and WP-CLI commands.
 * Version:           1.0.0
 * Requires at least: 6.6
 * Requires PHP:      7.4
 * Author:            Acme Agency
 * Author URI:        https://example.com
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       acme-events
 * Domain Path:       /languages
 * Requires Plugins:  woocommerce
 * Update URI:        false
 */
```

What the less obvious fields do:

- **Requires at least / Requires PHP:** WordPress refuses to activate the plugin on older versions and shows a clear message instead of a fatal error.
- **Text Domain:** must match the plugin folder slug for translations from translate.wordpress.org to load. Since WordPress 4.6 plugins hosted on WordPress.org do not need to call `load_plugin_textdomain()`.
- **Requires Plugins** (WordPress 6.5+): a comma-separated list of WordPress.org plugin slugs. WordPress will not activate your plugin until the dependencies are active, and it prevents deactivating a dependency while your plugin needs it. Leave it out if you do not depend on another plugin.
- **Update URI:** set to `false` (or your own domain) for private plugins so WordPress never offers an update from a WordPress.org plugin that happens to share your slug.

Plugins published on WordPress.org also need a `readme.txt` with `Tested up to` and `Stable tag`. The `Tested up to` value should be the newest major version you have actually tested, for example `7.2`.

## A plugin folder structure that scales

```text
acme-events/
├── acme-events.php          Main file: header, constants, autoloader, bootstrap. Nothing else.
├── uninstall.php            Runs when the user deletes the plugin.
├── readme.txt               WordPress.org readme.
├── composer.json            PSR-4 autoloading, dev tools (PHPUnit, PHPCS).
├── package.json             @wordpress/scripts for blocks and admin JavaScript.
├── src/                     PHP classes, namespaced Acme\Events\...
│   ├── Plugin.php
│   ├── PostTypes/Event.php
│   ├── Rest/EventsController.php
│   └── Cli/EventsCommand.php
├── blocks/                  Block source: one folder per block with block.json.
├── build/                   Compiled blocks and scripts (created by npm run build).
├── templates/               PHP view files, loaded with include.
├── languages/               .pot, .po, .mo and JSON translation files.
└── tests/                   PHPUnit and end-to-end tests.
```

Keep business logic in classes under `src/`, keep HTML in `templates/`, and keep the main file as a short bootstrap. Ship `build/` in releases, but do not ship `node_modules/`, `tests/` or source maps.

## The main plugin file

```php
<?php
/**
 * Plugin Name: Acme Events
 * Version:     1.0.0
 * Text Domain: acme-events
 */

namespace Acme\Events;

defined( 'ABSPATH' ) || exit; // Stop if this file is opened directly.

const VERSION     = '1.0.0';
const PLUGIN_FILE = __FILE__;

define( 'ACME_EVENTS_DIR', plugin_dir_path( __FILE__ ) );
define( 'ACME_EVENTS_URL', plugin_dir_url( __FILE__ ) );

if ( is_readable( __DIR__ . '/vendor/autoload.php' ) ) {
	require __DIR__ . '/vendor/autoload.php';
}

register_activation_hook( __FILE__, array( Activator::class, 'activate' ) );
register_deactivation_hook( __FILE__, array( Activator::class, 'deactivate' ) );

add_action( 'plugins_loaded', array( Plugin::class, 'boot' ) );
```

A few rules hide in that short file:

- `defined( 'ABSPATH' ) || exit;` at the top of every PHP file stops direct requests to `wp-content/plugins/acme-events/src/...` from running code outside WordPress.
- Use `plugin_dir_path()` and `plugin_dir_url()` (or `plugins_url()`) instead of hard-coded paths. Sites move `wp-content`, use multisite subfolders or serve plugins from a CDN.
- Register the activation and deactivation hooks in the main file, at load time. Registering them inside another hook callback is too late.
- Boot on `plugins_loaded` (or `init` for things that need the current user, rewrite rules or translations) so other plugins are loaded and can be detected.

A simple bootstrap class wires everything to hooks and nothing more:

```php
<?php
namespace Acme\Events;

defined( 'ABSPATH' ) || exit;

final class Plugin {
	public static function boot(): void {
		add_action( 'init', array( PostTypes\Event::class, 'register' ) );
		add_action( 'rest_api_init', array( new Rest\EventsController(), 'register_routes' ) );

		if ( defined( 'WP_CLI' ) && WP_CLI ) {
			\WP_CLI::add_command( 'acme-events', Cli\EventsCommand::class );
		}
	}
}
```

## Prefixes and namespaces

Every plugin and theme shares one global PHP namespace, one options table and one set of hook names. Collisions cause fatal errors and data bugs that only appear on some sites.

- Put PHP classes and functions in a namespace (`Acme\Events`) or prefix them (`acme_events_`). A prefix shorter than four characters, or a generic one like `wp_` or `my_`, is not a prefix.
- Prefix option names, transient keys, meta keys, custom hook names, post type and taxonomy slugs, script and style handles, nonce actions, cron event names and database tables.
- Meta keys that start with an underscore (`_acme_event_date`) are hidden from the Custom Fields panel. Use that for data the user should not edit by hand.

```php
<?php
// Bad: generic names that another plugin may also use.
update_option( 'settings', array( 'api_key' => 'abc' ) );
do_action( 'after_save' );

// Good: every global name carries the plugin prefix.
update_option( 'acme_events_settings', array( 'api_key' => 'abc' ), false );
do_action( 'acme_events_after_save' );
```

## Activation, deactivation and uninstall

| Hook | Runs when | Use it for | Do not |
| --- | --- | --- | --- |
| `register_activation_hook` | The user activates the plugin | Create custom tables, add capabilities, set default options, flush rewrite rules once | Output HTML, redirect, assume `init` has run |
| `register_deactivation_hook` | The user deactivates it | Clear scheduled cron events, flush rewrite rules | Delete user data |
| `uninstall.php` | The user deletes it from the Plugins screen | Delete options, custom tables, user meta and transients the plugin created | Rely on your plugin's classes being loaded |

```php
<?php
namespace Acme\Events;

defined( 'ABSPATH' ) || exit;

final class Activator {
	public static function activate(): void {
		// Register the post type first so its rewrite rules exist, then flush once.
		PostTypes\Event::register();
		flush_rewrite_rules();

		add_option( 'acme_events_settings', array( 'per_page' => 10 ), '', false );

		if ( ! wp_next_scheduled( 'acme_events_daily_cleanup' ) ) {
			wp_schedule_event( time(), 'daily', 'acme_events_daily_cleanup' );
		}
	}

	public static function deactivate(): void {
		wp_clear_scheduled_hook( 'acme_events_daily_cleanup' );
		flush_rewrite_rules();
	}
}
```

`uninstall.php` runs without your plugin being active, so it must be self-contained:

```php
<?php
// uninstall.php
defined( 'WP_UNINSTALL_PLUGIN' ) || exit;

delete_option( 'acme_events_settings' );
delete_metadata( 'user', 0, 'acme_events_dismissed_notice', '', true );

global $wpdb;
$wpdb->query( "DROP TABLE IF EXISTS {$wpdb->prefix}acme_events_log" );

// On multisite, repeat for every site.
if ( is_multisite() ) {
	foreach ( get_sites( array( 'fields' => 'ids' ) ) as $site_id ) {
		switch_to_blog( $site_id );
		delete_option( 'acme_events_settings' );
		restore_current_blog();
	}
}
```

Never delete user content (posts of your custom post type, orders, uploaded files) on uninstall without an explicit opt-in setting. Users often delete and reinstall plugins to fix problems.

## Plugin or theme: where code belongs

Ask one question: **if the user switches themes, should this keep working?**

- Custom post types, taxonomies, shortcodes, blocks with saved content, REST endpoints, integrations and business rules belong in a plugin. Content created with them must survive a redesign.
- Templates, styles, `theme.json`, block patterns tied to the design and presentation-only blocks belong in the theme.
- Site-specific snippets that you would otherwise paste into `functions.php` belong in a small custom plugin or a must-use plugin in `wp-content/mu-plugins/`. Must-use plugins load before normal plugins and cannot be deactivated from the dashboard, which makes them a good place for code the site cannot run without.

## Checklist

- [ ] A local site with `WP_DEBUG`, `WP_DEBUG_LOG` and Query Monitor, and no notices in `debug.log`.
- [ ] The plugin header declares `Requires at least`, `Requires PHP`, `Text Domain` and `License`.
- [ ] Every PHP file starts with `defined( 'ABSPATH' ) || exit;` (or the uninstall guard).
- [ ] All global names (functions, options, meta keys, hooks, handles, tables) are prefixed or namespaced.
- [ ] The main file only bootstraps; logic lives in classes under `src/`.
- [ ] Activation flushes rewrite rules once; deactivation clears cron events; `uninstall.php` removes plugin data but not user content.
- [ ] Tested on the oldest and newest WordPress and PHP versions you declare.
