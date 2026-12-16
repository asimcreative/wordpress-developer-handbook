# WP-CLI

WP-CLI is the command line interface for WordPress. It installs and updates sites, manages plugins, users and content, runs database search-replace during migrations, inspects cron and caches, and lets you write your own commands for imports, maintenance and one-off fixes. Anything you do more than twice in the dashboard is a candidate for a WP-CLI command or script.

[Back to the handbook](../README.md#chapters) | Previous: [Performance](09-performance.md) | Next: [WooCommerce Hooks Basics](11-woocommerce-hooks-basics.md)

## Contents

- [Installing and global flags](#installing-and-global-flags)
- [Everyday commands](#everyday-commands)
- [Database and migrations](#database-and-migrations)
- [Debugging from the command line](#debugging-from-the-command-line)
- [Writing a custom command](#writing-a-custom-command)
- [Progress bars, output formats and batching](#progress-bars-output-formats-and-batching)
- [Aliases and config files](#aliases-and-config-files)
- [Checklist](#checklist)

## Installing and global flags

```bash
curl -O https://raw.githubusercontent.com/wp-cli/builds/gh-pages/phar/wp-cli.phar
php wp-cli.phar --info
chmod +x wp-cli.phar
sudo mv wp-cli.phar /usr/local/bin/wp

wp cli update   # Update WP-CLI itself.
```

Global flags work with every command:

| Flag | Use |
| --- | --- |
| `--path=/var/www/site` | Run against a WordPress install in another folder |
| `--url=https://shop.example.com` | Pick the site on multisite, or set the URL for `home_url()` |
| `--user=admin` | Run as a user, so capability checks pass |
| `--skip-plugins`, `--skip-themes` | Recover a site that a broken plugin or theme takes down |
| `--skip-plugins=slow-plugin` | Skip only one plugin |
| `--quiet`, `--debug` | Less or more output |
| `--ssh=user@host/path` | Run the command on a remote server over SSH |

## Everyday commands

```bash
# Core
wp core download --locale=en_US
wp core install --url=https://example.test --title="Acme" --admin_user=admin --admin_email=admin@example.com --prompt=admin_password
wp core update && wp core update-db
wp core verify-checksums          # Detect modified core files.

# Plugins and themes
wp plugin install query-monitor --activate
wp plugin list --update=available
wp plugin update --all --dry-run
wp plugin deactivate --all        # Quick test for a plugin conflict.
wp plugin verify-checksums --all  # Plugins from WordPress.org only.
wp theme activate twentytwentyfive

# Users
wp user list --role=administrator --fields=ID,user_login,user_email
wp user create editor1 editor@example.com --role=editor --prompt=user_pass
wp user update 1 --prompt=user_pass
wp user session destroy 1 --all

# Content
wp post list --post_type=acme_event --post_status=publish --fields=ID,post_title --format=table
wp post create --post_type=page --post_title="Contact" --post_status=publish
wp post meta update 42 acme_event_seats 120
wp term create acme_city "Faisalabad"
wp media regenerate --only-missing --yes

# Options, cache, rewrite rules
wp option get blogname
wp option update blog_public 0
wp cache flush
wp transient delete --expired
wp rewrite flush
wp maintenance-mode activate
```

Use `--prompt` for passwords so they do not end up in your shell history.

## Database and migrations

```bash
# Backup and restore
wp db export backup-$(date +%F).sql
wp db import backup-2026-12-16.sql

# Moving from staging to production: replace the URL everywhere, including serialized data.
wp search-replace 'https://staging.example.com' 'https://example.com' --all-tables --precise --dry-run
wp search-replace 'https://staging.example.com' 'https://example.com' --all-tables --precise

# Export a replaced copy without touching the live database.
wp search-replace 'https://example.com' 'https://example.test' --export=local.sql

# Inspect
wp db size --tables --human-readable
wp db query "SELECT COUNT(*) FROM $(wp db prefix)postmeta"
wp db check
wp db optimize
```

`wp search-replace` understands PHP serialized data and fixes string lengths, which a plain SQL `REPLACE()` breaks. Always run it with `--dry-run` first and back up the database.

## Debugging from the command line

```bash
wp eval 'var_dump( get_option( "acme_events_settings" ) );'
wp eval-file scripts/fix-dates.php
wp shell                                    # Interactive PHP with WordPress loaded.

wp cron event list
wp cron event run acme_events_sync
wp cron test

wp config get WP_DEBUG
wp config set WP_DEBUG true --raw
wp config set WP_DEBUG_LOG true --raw

wp option list --autoload=on --fields=option_name,size_bytes --orderby=size_bytes --order=desc | head -20
wp transient list --search=acme_*

wp package install wp-cli/profile-command
wp profile stage --url=https://example.com/events/
wp profile hook init --spotlight
```

## Writing a custom command

Register commands only when WP-CLI is running. A class with public methods becomes a command with subcommands; the PHPDoc block becomes the help text and defines the arguments, which WP-CLI validates for you.

```php
<?php
namespace Acme\Events\Cli;

use WP_CLI;
use WP_CLI\Utils;

defined( 'ABSPATH' ) || exit;

/**
 * Manage Acme events.
 */
final class EventsCommand {
	/**
	 * Lists upcoming events.
	 *
	 * ## OPTIONS
	 *
	 * [--city=<slug>]
	 * : Only events in this city.
	 *
	 * [--format=<format>]
	 * : Output format.
	 * ---
	 * default: table
	 * options:
	 *   - table
	 *   - csv
	 *   - json
	 *   - count
	 * ---
	 *
	 * ## EXAMPLES
	 *
	 *     wp acme-events upcoming --city=karachi
	 *     wp acme-events upcoming --format=json
	 *
	 * @param array $args       Positional arguments.
	 * @param array $assoc_args Named arguments.
	 */
	public function upcoming( array $args, array $assoc_args ): void {
		$query = array(
			'post_type'      => 'acme_event',
			'posts_per_page' => 100,
			'no_found_rows'  => true,
			'meta_key'       => 'acme_event_date',
			'orderby'        => 'meta_value',
			'order'          => 'ASC',
		);

		$city = Utils\get_flag_value( $assoc_args, 'city' );
		if ( $city ) {
			$query['tax_query'] = array(
				array(
					'taxonomy' => 'acme_city',
					'field'    => 'slug',
					'terms'    => sanitize_title( $city ),
				),
			);
		}

		$rows = array_map(
			function ( \WP_Post $post ): array {
				return array(
					'ID'    => $post->ID,
					'title' => $post->post_title,
					'date'  => get_post_meta( $post->ID, 'acme_event_date', true ),
				);
			},
			get_posts( $query )
		);

		Utils\format_items( $assoc_args['format'], $rows, array( 'ID', 'title', 'date' ) );
	}

	/**
	 * Deletes events older than a number of days.
	 *
	 * ## OPTIONS
	 *
	 * [--days=<days>]
	 * : Age in days.
	 * ---
	 * default: 365
	 * ---
	 *
	 * [--dry-run]
	 * : Show what would be deleted.
	 *
	 * [--yes]
	 * : Skip the confirmation.
	 *
	 * @subcommand delete-old
	 */
	public function delete_old( array $args, array $assoc_args ): void {
		$days    = absint( $assoc_args['days'] );
		$dry_run = (bool) Utils\get_flag_value( $assoc_args, 'dry-run', false );
		$cutoff  = gmdate( 'Y-m-d', time() - $days * DAY_IN_SECONDS );

		$ids = get_posts(
			array(
				'post_type'      => 'acme_event',
				'post_status'    => 'any',
				'fields'         => 'ids',
				'posts_per_page' => -1, // CLI only, where a full list is intended.
				'meta_query'     => array(
					array(
						'key'     => 'acme_event_date',
						'value'   => $cutoff,
						'compare' => '<',
						'type'    => 'DATE',
					),
				),
			)
		);

		if ( ! $ids ) {
			WP_CLI::success( 'Nothing to delete.' );
			return;
		}

		if ( $dry_run ) {
			WP_CLI::log( sprintf( 'Would delete %d events: %s', count( $ids ), implode( ', ', $ids ) ) );
			return;
		}

		WP_CLI::confirm( sprintf( 'Delete %d events older than %s?', count( $ids ), $cutoff ), $assoc_args );

		foreach ( $ids as $id ) {
			wp_delete_post( $id, true );
		}

		WP_CLI::success( sprintf( 'Deleted %d events.', count( $ids ) ) );
	}
}
```

Register it from the plugin bootstrap:

```php
<?php
if ( defined( 'WP_CLI' ) && WP_CLI ) {
	WP_CLI::add_command( 'acme-events', Acme\Events\Cli\EventsCommand::class );
}
```

```bash
wp help acme-events upcoming
wp acme-events upcoming --city=karachi --format=csv > karachi-events.csv
wp acme-events delete-old --days=730 --dry-run
```

Exit with an error (and a non-zero status for scripts and CI) using `WP_CLI::error( 'Message' )`. Use `WP_CLI::warning()` for problems that should not stop the command.

## Progress bars, output formats and batching

Long imports must not load everything into memory at once. Process in batches, show progress and clear caches between batches.

```php
<?php
namespace Acme\Events\Cli;

use WP_CLI;
use WP_CLI\Utils;

final class ImportCommand {
	/**
	 * Imports events from a CSV file with title,date,city columns.
	 *
	 * <file>
	 * : Path to the CSV file.
	 */
	public function __invoke( array $args ): void {
		$handle = fopen( $args[0], 'r' );
		if ( ! $handle ) {
			WP_CLI::error( "Cannot open {$args[0]}." );
		}

		$lines    = max( 0, count( file( $args[0] ) ) - 1 );
		$progress = Utils\make_progress_bar( 'Importing events', $lines );
		$header   = fgetcsv( $handle );
		$count    = 0;

		wp_defer_term_counting( true );

		while ( ( $row = fgetcsv( $handle ) ) !== false ) {
			$data = array_combine( $header, $row );
			$id   = wp_insert_post(
				array(
					'post_type'   => 'acme_event',
					'post_status' => 'publish',
					'post_title'  => sanitize_text_field( $data['title'] ),
					'meta_input'  => array( 'acme_event_date' => sanitize_text_field( $data['date'] ) ),
				),
				true
			);

			if ( is_wp_error( $id ) ) {
				WP_CLI::warning( $id->get_error_message() );
			} else {
				wp_set_object_terms( $id, sanitize_text_field( $data['city'] ), 'acme_city' );
				++$count;
			}

			$progress->tick();

			if ( 0 === $count % 200 ) {
				wp_cache_flush_runtime(); // Free memory held by the runtime object cache (WordPress 6.0+).
			}
		}

		wp_defer_term_counting( false );
		$progress->finish();
		fclose( $handle );

		WP_CLI::success( "Imported {$count} events." );
	}
}
```

## Aliases and config files

A `wp-cli.yml` in the project root sets defaults and aliases for every command run in that folder.

```yaml
path: public
url: https://acme.test

@staging:
  ssh: deploy@staging.example.com/var/www/acme/public
@production:
  ssh: deploy@example.com/var/www/acme/public

core download:
  locale: en_US
```

```bash
wp @staging plugin list
wp @production db export - > production.sql
wp @production cache flush
```

## Checklist

- [ ] Repetitive admin tasks (imports, cleanups, migrations) are WP-CLI commands with `--dry-run`.
- [ ] Destructive commands ask for confirmation with `WP_CLI::confirm()` and accept `--yes` for scripts.
- [ ] Commands document their arguments in PHPDoc so `wp help` is useful.
- [ ] Large jobs run in batches, with a progress bar and runtime cache flushes.
- [ ] Migrations use `wp search-replace` with `--dry-run` first and a database backup.
- [ ] Production cron runs through `wp cron event run --due-now` from the system crontab.
- [ ] Remote environments are reachable through aliases in `wp-cli.yml`.
