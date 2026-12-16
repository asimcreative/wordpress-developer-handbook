# Performance

A slow WordPress site is almost always slow for a few specific reasons: too many or too heavy database queries, large autoloaded options, scripts and styles loaded on every page, unoptimised images, and remote requests during page generation. This chapter shows how to measure first, then fix each cause with the caching layers, query arguments and asset loading features that WordPress 6.6 and later provide.

[Back to the handbook](../README.md#chapters) | Previous: [Security: Nonces, Escaping and Sanitizing](08-security-nonces-escaping-and-sanitizing.md) | Next: [WP-CLI](10-wp-cli.md)

## Contents

- [Measure before you optimise](#measure-before-you-optimise)
- [Efficient queries](#efficient-queries)
- [Transients and the object cache](#transients-and-the-object-cache)
- [Autoloaded options](#autoloaded-options)
- [Loading scripts and styles](#loading-scripts-and-styles)
- [Images](#images)
- [Background work with cron and Action Scheduler](#background-work-with-cron-and-action-scheduler)
- [Page caching and headers](#page-caching-and-headers)
- [Checklist](#checklist)

## Measure before you optimise

| Tool | What it tells you |
| --- | --- |
| Query Monitor | Queries per page with the calling function, duplicates, slow queries, hooks, HTTP calls, enqueued assets. |
| Site Health (Tools > Site Health) | Autoloaded options size, object cache, PHP version, page cache headers. |
| `wp profile` (WP-CLI package) | Time spent per hook and per stage of the request. |
| PageSpeed Insights, Lighthouse, Chrome DevTools | Core Web Vitals (LCP, INP, CLS), render-blocking assets, image sizes. |
| Server logs, New Relic, Tideways, Xdebug profiler | Slow PHP functions in production-like traffic. |

Measure a page logged out (what visitors see, usually cached) and logged in (uncached, what editors and customers see), and compare before and after every change.

## Efficient queries

```php
<?php
// Only IDs, no pagination count, no term or meta cache priming you do not need.
$acme_ids = get_posts(
	array(
		'post_type'              => 'acme_event',
		'posts_per_page'         => 50,
		'fields'                 => 'ids',
		'no_found_rows'          => true,
		'update_post_meta_cache' => false,
		'update_post_term_cache' => false,
	)
);

// Avoid N+1: prime caches for a list of IDs in one query each.
_prime_post_caches( $acme_ids, true, true );
update_meta_cache( 'post', $acme_ids );
```

- Never use `posts_per_page => -1` or `nopaging => true` on content that grows.
- `orderby => 'rand'` and `meta_query` with `LIKE` or on unindexed values do full table scans. Precompute (store a random order daily, or use a taxonomy) instead.
- `post__not_in` with large arrays is slow; filter the few IDs out in PHP after the query.
- Use `WP_Query`'s `date_query` instead of `meta_query` when the post date is the date you need.
- Store data that is queried by several columns in a custom table with proper indexes.
- Do not run queries inside loops. Collect IDs, query once, then map the results.

## Transients and the object cache

The **object cache** (`wp_cache_*`) stores values in memory for the current request, and across requests when a persistent backend (Redis, Memcached) is installed. **Transients** store values with an expiry: in the object cache when it is persistent, otherwise in the options table.

```php
<?php
function acme_get_exchange_rate(): float {
	$cached = get_transient( 'acme_pkr_usd_rate' );
	if ( false !== $cached ) {
		return (float) $cached;
	}

	$response = wp_safe_remote_get( 'https://api.example.com/v1/rates?base=USD&symbols=PKR', array( 'timeout' => 3 ) );
	if ( is_wp_error( $response ) || 200 !== wp_remote_retrieve_response_code( $response ) ) {
		// Cache the failure briefly so a down API does not slow every page.
		set_transient( 'acme_pkr_usd_rate', 0, 5 * MINUTE_IN_SECONDS );
		return 0.0;
	}

	$body = json_decode( wp_remote_retrieve_body( $response ), true );
	$rate = (float) ( $body['rates']['PKR'] ?? 0 );
	set_transient( 'acme_pkr_usd_rate', $rate, 6 * HOUR_IN_SECONDS );

	return $rate;
}
```

Use the object cache directly for data derived from the database that you can invalidate precisely:

```php
<?php
function acme_upcoming_event_ids( string $city ): array {
	$key   = 'upcoming_' . md5( $city );
	$group = 'acme_events';

	// wp_cache_get_last_changed() returns a value that changes when we bump it below.
	$key .= ':' . wp_cache_get_last_changed( $group );

	$ids = wp_cache_get( $key, $group );
	if ( false === $ids ) {
		$ids = get_posts(
			array(
				'post_type'      => 'acme_event',
				'fields'         => 'ids',
				'posts_per_page' => 20,
				'no_found_rows'  => true,
				'tax_query'      => array(
					array(
						'taxonomy' => 'acme_city',
						'field'    => 'slug',
						'terms'    => $city,
					),
				),
			)
		);
		wp_cache_set( $key, $ids, $group, HOUR_IN_SECONDS );
	}

	return $ids;
}

// Invalidate every cached list in the group when an event changes.
add_action( 'save_post_acme_event', 'acme_events_bump_cache' );
add_action( 'deleted_post', 'acme_events_bump_cache' );

function acme_events_bump_cache(): void {
	wp_cache_set_last_changed( 'acme_events' );
}
```

Notes:

- Transients can disappear at any time (cache eviction, `wp transient delete --all`). Always handle `false`.
- Store `0` or an empty array, not `false`, when "nothing found" is a valid cached answer.
- Use `wp_cache_get_multiple()` and `wp_cache_set_multiple()` (WordPress 6.0+) for batches.
- Without a persistent object cache, transients without an expiry are autoloaded. Always set an expiry.
- `wp_cache_set_last_changed()` was added in WordPress 6.3. On older versions, set the `last_changed` key yourself with `microtime()`.

## Autoloaded options

All autoloaded options are loaded on every request, logged in or not. A plugin that stores a 2 MB log in an autoloaded option slows every page of the site.

```bash
# The biggest autoloaded options.
wp db query "SELECT option_name, LENGTH(option_value) AS bytes FROM $(wp db prefix)options WHERE autoload IN ('yes','on','auto-on','auto') ORDER BY bytes DESC LIMIT 20"

# Total size.
wp db query "SELECT SUM(LENGTH(option_value)) FROM $(wp db prefix)options WHERE autoload IN ('yes','on','auto-on','auto')"
```

```php
<?php
// Store large or rarely used data without autoload.
update_option( 'acme_events_import_report', $acme_report, false );

// Fix options created by older versions of your plugin (WordPress 6.4+).
wp_set_option_autoload( 'acme_events_import_report', false );
```

## Loading scripts and styles

Load assets only where they are needed, and let the browser download them without blocking rendering.

```php
<?php
add_action( 'wp_enqueue_scripts', 'acme_events_assets' );

function acme_events_assets(): void {
	if ( ! is_singular( 'acme_event' ) && ! is_post_type_archive( 'acme_event' ) ) {
		return; // Not an events page: load nothing.
	}

	$asset = include ACME_EVENTS_DIR . 'build/frontend.asset.php'; // Created by @wordpress/scripts.

	wp_enqueue_script(
		'acme-events-frontend',
		ACME_EVENTS_URL . 'build/frontend.js',
		$asset['dependencies'],
		$asset['version'],
		array(
			'strategy'  => 'defer', // WordPress 6.3+: defer or async.
			'in_footer' => true,
		)
	);

	wp_enqueue_style( 'acme-events', ACME_EVENTS_URL . 'build/frontend.css', array(), $asset['version'] );
}

// ES modules (WordPress 6.5+): loaded as type="module" with an import map.
add_action( 'wp_enqueue_scripts', 'acme_events_module' );

function acme_events_module(): void {
	if ( is_singular( 'acme_event' ) ) {
		wp_enqueue_script_module( 'acme-events-map', ACME_EVENTS_URL . 'build/map.js', array(), '1.0.0' );
	}
}
```

- Blocks registered from `block.json` already load their `viewScript`, `viewScriptModule` and `style` only on pages where the block appears. This is one of the strongest reasons to build features as blocks.
- Block themes load core block CSS per block by default. Classic themes can opt in with `add_filter( 'should_load_separate_core_block_assets', '__return_true' );`.
- Do not load jQuery for one click handler. Write plain JavaScript.
- Give scripts a version that changes on release (the `*.asset.php` hash or the plugin version), never `time()` or `null` on production.
- WordPress 6.8 added speculative loading: the browser prefetches likely next pages on links. Exclude URLs that must not be prefetched (logout, add-to-cart links) with the `wp_speculation_rules_href_exclude_paths` filter.

## Images

```php
<?php
// Register only the sizes you use. Every size is a file per upload.
add_action( 'after_setup_theme', 'acme_theme_image_sizes' );

function acme_theme_image_sizes(): void {
	add_image_size( 'acme-card', 600, 400, true );
}

// Output responsive images with srcset, sizes, width/height, lazy loading and decoding.
echo wp_get_attachment_image(
	get_post_thumbnail_id(),
	'acme-card',
	false,
	array(
		'sizes' => '(min-width: 1024px) 33vw, (min-width: 600px) 50vw, 100vw',
		'alt'   => get_the_title(),
	)
);

// The hero image above the fold should not be lazy loaded. WordPress adds
// fetchpriority="high" to the image it detects as the LCP candidate; you can force it:
echo wp_get_attachment_image(
	get_post_thumbnail_id(),
	'full',
	false,
	array(
		'loading'       => 'eager',
		'fetchpriority' => 'high',
	)
);
```

- Always output images with `wp_get_attachment_image()` or the Image block, not hand-written `<img>` tags, so `srcset`, `sizes`, `width`, `height`, `loading="lazy"` and `decoding="async"` are added.
- Upload WebP or AVIF (WordPress 6.5+ supports AVIF uploads when the server's image library does). Resize huge camera images before upload, or rely on the big image threshold (2560 px).

## Background work with cron and Action Scheduler

Anything slow that the visitor does not need to wait for (sending emails to many users, syncing with an API, generating reports) belongs in the background.

```php
<?php
// WP-Cron: schedule on activation, handle the event, unschedule on deactivation.
add_action( 'acme_events_sync', 'acme_events_run_sync' );

function acme_events_run_sync(): void {
	// Fetch and store data in small batches.
}

if ( ! wp_next_scheduled( 'acme_events_sync' ) ) {
	wp_schedule_event( time() + MINUTE_IN_SECONDS, 'hourly', 'acme_events_sync' );
}

// One-off job a minute from now, with arguments.
wp_schedule_single_event( time() + MINUTE_IN_SECONDS, 'acme_events_send_reminders', array( 42 ) );
```

WP-Cron only runs when someone visits the site. On production, disable the visitor trigger and run it from the server:

```php
<?php
// wp-config.php
define( 'DISABLE_WP_CRON', true );
```

```bash
# crontab -e: run due events every minute.
* * * * * cd /var/www/example.com && wp cron event run --due-now --quiet
```

For large queues, retries and logs, use [Action Scheduler](https://actionscheduler.org/) (bundled with WooCommerce): `as_enqueue_async_action( 'acme_events_send_reminder', array( 'registration_id' => 7 ), 'acme-events' );`.

## Page caching and headers

A full-page cache (server level such as Nginx FastCGI cache or LiteSpeed, a CDN, or a caching plugin) serves logged-out pages without running PHP at all. Your code must work with it:

- Do not output user-specific data (cart count, "Hello, Ali") into cached HTML. Load it with JavaScript from a REST endpoint, or use cookies the cache can vary on.
- Do not start PHP sessions or set cookies on every page; that usually disables the page cache.
- Nonces in cached pages expire after 12 to 24 hours. Fetch a fresh nonce through REST for forms on cached pages, or keep forms on uncached URLs.
- Send `nocache_headers()` on pages that must never be cached (account, checkout).

## Checklist

- [ ] Query Monitor shows no duplicate queries and no slow queries on key templates.
- [ ] No query uses `posts_per_page => -1`, `orderby => rand` or slow `meta_query` on high-traffic pages.
- [ ] Remote API results are cached with transients, including failures.
- [ ] Cached database results are invalidated on save with `wp_cache_set_last_changed()` or explicit deletes.
- [ ] Large or rarely used options are not autoloaded; total autoload size is checked in Site Health.
- [ ] Scripts load only on pages that need them, with `defer` or as modules, and have a release-based version.
- [ ] Images use `wp_get_attachment_image()` with correct `sizes`; the LCP image is not lazy loaded.
- [ ] Slow work runs in cron or Action Scheduler; production uses a real cron with `DISABLE_WP_CRON`.
- [ ] Pages work behind a full-page cache.
