# Hooks: Actions and Filters

Hooks are how WordPress lets you change its behaviour without editing core files. Actions let you run code at a moment in the request, filters let you change a value before WordPress uses it. Almost every plugin and theme feature is a hook callback, so understanding priorities, arguments, removal and timing saves hours of debugging.

[Back to the handbook](../README.md#chapters) | Previous: [Development Environment and Plugin Structure](01-development-environment-and-plugin-structure.md) | Next: [Custom Post Types and Taxonomies](03-custom-post-types-and-taxonomies.md)

## Contents

- [Actions vs filters](#actions-vs-filters)
- [Priority and accepted arguments](#priority-and-accepted-arguments)
- [Callbacks: functions, methods and closures](#callbacks-functions-methods-and-closures)
- [Removing hooks](#removing-hooks)
- [The request lifecycle: which hook when](#the-request-lifecycle-which-hook-when)
- [Creating your own hooks](#creating-your-own-hooks)
- [Useful hook helpers](#useful-hook-helpers)
- [Common mistakes](#common-mistakes)
- [Checklist](#checklist)

## Actions vs filters

| | Action | Filter |
| --- | --- | --- |
| Purpose | Do something at a point in time | Change a value and hand it back |
| Add a callback | `add_action( $hook, $callback, $priority, $args )` | `add_filter( $hook, $callback, $priority, $args )` |
| Fire the hook | `do_action( $hook, ...$args )` | `apply_filters( $hook, $value, ...$args )` |
| Return value | Ignored | **Required**: return the (changed) first argument |
| Side effects | Expected (save, send, output) | Avoid: a filter may run many times per request |

```php
<?php
// Action: send a Slack-style notification after a post is published.
add_action( 'transition_post_status', 'acme_notify_on_publish', 10, 3 );

function acme_notify_on_publish( string $new_status, string $old_status, WP_Post $post ): void {
	if ( 'publish' !== $new_status || 'publish' === $old_status || 'post' !== $post->post_type ) {
		return;
	}
	wp_remote_post(
		'https://hooks.example.com/notify',
		array(
			'body'     => wp_json_encode( array( 'title' => get_the_title( $post ) ) ),
			'headers'  => array( 'Content-Type' => 'application/json' ),
			'blocking' => false,
		)
	);
}

// Filter: change the excerpt length. Always return a value.
add_filter( 'excerpt_length', 'acme_excerpt_length' );

function acme_excerpt_length( int $length ): int {
	return is_front_page() ? 20 : $length;
}
```

## Priority and accepted arguments

- **Priority** (default `10`) orders callbacks on the same hook: lower runs first. Callbacks with the same priority run in the order they were added. Use `20` or `99` to run after most other code, `5` or `1` to run before it. `PHP_INT_MAX` is a last resort.
- **Accepted arguments** (default `1`) tells WordPress how many arguments to pass. If your callback needs the third argument of `save_post`, you must pass `3`, otherwise PHP throws an `ArgumentCountError`.

```php
<?php
// save_post passes ( $post_id, $post, $update ). We need all three.
add_action( 'save_post_acme_event', 'acme_events_save_meta', 10, 3 );

function acme_events_save_meta( int $post_id, WP_Post $post, bool $update ): void {
	if ( wp_is_post_autosave( $post_id ) || wp_is_post_revision( $post_id ) ) {
		return;
	}
	// Save meta here. See the security chapter for nonce and capability checks.
}
```

Use the most specific hook available. `save_post_{$post_type}` only fires for your post type, so you skip a type check and a callback call for every other post type.

## Callbacks: functions, methods and closures

```php
<?php
// Named function.
add_action( 'init', 'acme_register_things' );

// Static method.
add_action( 'init', array( Acme\Events\PostTypes\Event::class, 'register' ) );

// Instance method.
$acme_controller = new Acme\Events\Rest\EventsController();
add_action( 'rest_api_init', array( $acme_controller, 'register_routes' ) );

// Closure: fine for small site code, but it cannot be removed by other code.
add_filter(
	'body_class',
	function ( array $classes ): array {
		$classes[] = 'acme-theme';
		return $classes;
	}
);

// First-class callable syntax (PHP 8.1+). Only use it if you require PHP 8.1.
// add_action( 'init', $acme_controller->register_routes( ... ) );
```

Plugins distributed to other people should prefer named functions or methods on an object that others can reach, so site owners can unhook your behaviour without editing your code.

## Removing hooks

`remove_action()` and `remove_filter()` need **the same callback and the same priority** that was used when it was added, and they must run after the original `add_action()` call.

```php
<?php
// A theme added: add_action( 'wp_head', 'parent_theme_print_fonts', 5 );
// Remove it from a child theme after the parent theme has loaded.
add_action( 'after_setup_theme', 'acme_child_remove_parent_fonts', 20 );

function acme_child_remove_parent_fonts(): void {
	remove_action( 'wp_head', 'parent_theme_print_fonts', 5 );
}

// Removing a method added on an object you cannot reach is only possible if the
// plugin exposes the instance, for example through a function or a static getter.
add_action(
	'plugins_loaded',
	function (): void {
		if ( function_exists( 'some_plugin' ) ) {
			remove_action( 'wp_footer', array( some_plugin()->frontend, 'print_badge' ) );
		}
	},
	20
);
```

A common pattern is to add a filter only for one call and remove it right after, so it does not affect anything else in the request:

```php
<?php
function acme_get_upcoming_events(): array {
	add_filter( 'posts_where', 'acme_only_future_events' );
	$query = new WP_Query(
		array(
			'post_type'        => 'acme_event',
			'suppress_filters' => false,
		)
	);
	remove_filter( 'posts_where', 'acme_only_future_events' );

	return $query->posts;
}
```

## The request lifecycle: which hook when

A front-end request fires these hooks in order (simplified). Hooking too early is the most common cause of "function does not exist" or "current user is 0" bugs.

| Hook | What is ready | Typical use |
| --- | --- | --- |
| `muplugins_loaded` | Must-use plugins | Rarely needed |
| `plugins_loaded` | All active plugins | Detect other plugins, boot your plugin |
| `after_setup_theme` | The active theme's `functions.php` | `add_theme_support()`, image sizes, nav menus |
| `init` | Current user, translations | Register post types, taxonomies, blocks, shortcodes, rewrite rules |
| `wp_loaded` | Everything above | Handle form posts that redirect |
| `rest_api_init` | REST server (REST requests only) | `register_rest_route()`, `register_rest_field()` |
| `parse_request`, `pre_get_posts` | Query vars | Change the main query |
| `wp` | The main query has run | Code that needs the queried object |
| `template_redirect` | Conditional tags (`is_singular()` ...) | Redirects, access control |
| `wp_enqueue_scripts` | Front-end page about to render | Enqueue scripts and styles |
| `wp_head`, `wp_body_open`, `wp_footer` | Page output | Print small inline tags only |
| `shutdown` | Response sent | Logging |

Admin requests use `admin_init`, `admin_menu`, `current_screen` and `admin_enqueue_scripts`. AJAX requests (`admin-ajax.php`) fire `admin_init` too, so do not redirect from `admin_init` without checking `wp_doing_ajax()`.

Since WordPress 6.7, loading translations for your text domain before `init` triggers a `_load_textdomain_just_in_time` notice. Calling `__()` at file load time or in `plugins_loaded` is the usual cause: move that code to `init` or later.

## Creating your own hooks

Add hooks to your own plugin so other developers can extend it without forking. Document the arguments with a PHPDoc block, prefix the name, and never change the arguments of a released hook.

```php
<?php
/**
 * Filters the arguments used to query upcoming events.
 *
 * @since 1.2.0
 *
 * @param array $args  WP_Query arguments.
 * @param int   $limit Number of events requested.
 */
$acme_args = apply_filters(
	'acme_events_upcoming_query_args',
	array(
		'post_type'      => 'acme_event',
		'posts_per_page' => 5,
		'meta_key'       => 'acme_event_date',
		'orderby'        => 'meta_value',
		'order'          => 'ASC',
	),
	5
);

/**
 * Fires after an event registration is saved.
 *
 * @since 1.0.0
 *
 * @param int   $registration_id Registration post ID.
 * @param array $data            Sanitized form data.
 */
do_action( 'acme_events_registration_saved', 123, array( 'name' => 'Ayesha' ) );
```

To rename a hook later, keep the old one working with `apply_filters_deprecated()` or `do_action_deprecated()`, which show a deprecation notice to developers with `WP_DEBUG` on.

## Useful hook helpers

```php
<?php
// Return-value helpers for one-line filters.
add_filter( 'xmlrpc_enabled', '__return_false' );
add_filter( 'acme_events_show_badge', '__return_true' );
add_filter( 'acme_events_extra_fields', '__return_empty_array' );

// Inspect hooks while debugging.
if ( has_action( 'wp_head', 'wp_generator' ) ) {
	remove_action( 'wp_head', 'wp_generator' );
}

// How many times did an action fire so far?
if ( did_action( 'acme_events_loaded' ) ) {
	// Safe to use the plugin API.
}

// Which hook is running right now?
$acme_hook = current_filter();

// Is this callback running inside a specific action?
if ( doing_action( 'save_post' ) ) {
	// Avoid triggering another save from here.
}
```

## Common mistakes

```php
<?php
// Bad: filter that echoes instead of returning. The title disappears.
add_filter(
	'the_title',
	function ( $title ) {
		echo strtoupper( $title );
	}
);

// Good: filters return.
add_filter(
	'the_title',
	function ( $title ) {
		return is_admin() ? $title : wp_strip_all_tags( $title );
	}
);

// Bad: infinite loop. wp_update_post() fires save_post again.
add_action(
	'save_post',
	function ( $post_id ) {
		wp_update_post( array( 'ID' => $post_id, 'post_excerpt' => 'x' ) );
	}
);

// Good: unhook yourself while updating, then hook back.
add_action( 'save_post', 'acme_set_excerpt' );

function acme_set_excerpt( int $post_id ): void {
	remove_action( 'save_post', 'acme_set_excerpt' );
	wp_update_post( array( 'ID' => $post_id, 'post_excerpt' => 'x' ) );
	add_action( 'save_post', 'acme_set_excerpt' );
}
```

Other mistakes worth recognising in code review:

- Registering a post type, taxonomy or block outside `init` (too early, or on `wp_loaded` which is too late for some features).
- Using `pre_get_posts` without checking `$query->is_main_query()` and `! is_admin()`, which changes every query on the page, including menus and admin lists.
- Heavy work (remote requests, big queries) in hooks that fire on every request, such as `init`. Cache the result or move it to cron.
- Type-hinting filter arguments too strictly. Other plugins sometimes pass `null` or a string where you expect an array. Validate instead of crashing the site.

## Checklist

- [ ] Every filter callback returns a value of the expected type.
- [ ] The accepted-arguments count matches the parameters the callback uses.
- [ ] Post types, taxonomies and blocks register on `init`; assets enqueue on `wp_enqueue_scripts` or `admin_enqueue_scripts`.
- [ ] `pre_get_posts` callbacks check `is_main_query()` and `is_admin()`.
- [ ] Custom hooks are prefixed and documented with `@since` and `@param`.
- [ ] Callbacks that other people may want to remove are named functions or reachable methods, not closures.
- [ ] No hook callback causes itself to fire again.
