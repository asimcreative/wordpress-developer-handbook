# Custom Post Types and Taxonomies

Custom post types turn WordPress into a content system for anything: events, properties, courses, testimonials, team members. Custom taxonomies group that content the way categories and tags group posts. This chapter shows registration with the arguments that matter for the block editor and the REST API, querying custom content efficiently, templates in classic and block themes, and the rewrite rule pitfalls everyone hits once.

[Back to the handbook](../README.md#chapters) | Previous: [Hooks: Actions and Filters](02-hooks-actions-and-filters.md) | Next: [Metadata, Options and Settings](04-metadata-options-and-settings.md)

## Contents

- [When to use a custom post type](#when-to-use-a-custom-post-type)
- [Registering a post type](#registering-a-post-type)
- [Arguments that matter](#arguments-that-matter)
- [Registering a taxonomy](#registering-a-taxonomy)
- [Block editor templates for a post type](#block-editor-templates-for-a-post-type)
- [Querying custom content](#querying-custom-content)
- [Changing the main query with pre_get_posts](#changing-the-main-query-with-pre_get_posts)
- [Templates in classic and block themes](#templates-in-classic-and-block-themes)
- [Rewrite rules and permalinks](#rewrite-rules-and-permalinks)
- [Checklist](#checklist)

## When to use a custom post type

Use a custom post type when the content has its own fields, its own archive or URL structure, or its own permissions. Use a taxonomy when you need to group, filter or list content by a shared attribute.

| Content | Model |
| --- | --- |
| Events with a date, venue and ticket link | Post type `acme_event` with meta fields |
| Event type (workshop, meetup, webinar) | Hierarchical taxonomy `acme_event_type` |
| Cities where events happen (Karachi, Lahore, Islamabad) | Non-hierarchical taxonomy `acme_city` |
| Site-wide "About us" text | A page or a pattern, not a post type |
| Data with millions of rows and no editorial workflow (logs, analytics) | A custom table, not posts |

Post type slugs are limited to 20 characters and taxonomy slugs to 32. Use lowercase letters, numbers and underscores, and prefix them. Do not use reserved names like `post`, `page`, `attachment`, `type`, `order` or `author`.

## Registering a post type

Register on `init`, every request. Registration is not stored in the database.

```php
<?php
namespace Acme\Events\PostTypes;

defined( 'ABSPATH' ) || exit;

final class Event {
	public const POST_TYPE = 'acme_event';

	public static function register(): void {
		register_post_type(
			self::POST_TYPE,
			array(
				'labels'        => array(
					'name'               => _x( 'Events', 'post type general name', 'acme-events' ),
					'singular_name'      => _x( 'Event', 'post type singular name', 'acme-events' ),
					'add_new_item'       => __( 'Add New Event', 'acme-events' ),
					'edit_item'          => __( 'Edit Event', 'acme-events' ),
					'view_item'          => __( 'View Event', 'acme-events' ),
					'search_items'       => __( 'Search Events', 'acme-events' ),
					'not_found'          => __( 'No events found.', 'acme-events' ),
					'not_found_in_trash' => __( 'No events found in Trash.', 'acme-events' ),
					'all_items'          => __( 'All Events', 'acme-events' ),
					'menu_name'          => _x( 'Events', 'admin menu', 'acme-events' ),
				),
				'public'        => true,
				'show_in_rest'  => true, // Required for the block editor.
				'menu_icon'     => 'dashicons-calendar-alt',
				'menu_position' => 20,
				'supports'      => array( 'title', 'editor', 'excerpt', 'thumbnail', 'custom-fields', 'revisions' ),
				'has_archive'   => 'events',
				'rewrite'       => array(
					'slug'       => 'events',
					'with_front' => false,
				),
				'taxonomies'    => array( 'acme_event_type', 'acme_city' ),
				'template'      => array(
					array( 'core/paragraph', array( 'placeholder' => __( 'Describe the event…', 'acme-events' ) ) ),
				),
			)
		);
	}
}
```

## Arguments that matter

| Argument | Default | Why you care |
| --- | --- | --- |
| `public` | `false` | Sets the defaults for `publicly_queryable`, `show_ui`, `show_in_nav_menus` and `exclude_from_search`. |
| `show_in_rest` | `false` | Without it the post type uses the classic editor and is not in the REST API. |
| `rest_base` | post type slug | The REST URL: `/wp-json/wp/v2/{rest_base}`. Use a plural, readable name. |
| `supports` | `title`, `editor` | Add `custom-fields` if you register meta with `show_in_rest`, otherwise the editor cannot save it. |
| `has_archive` | `false` | `true` uses the slug, a string sets the archive URL. |
| `rewrite` | slug = post type | Set `with_front => false` so a `/blog/` permalink prefix is not added. |
| `hierarchical` | `false` | `true` makes it page-like (parent and child), which is slower for large sites. |
| `capability_type` / `map_meta_cap` | `post` | Give the post type its own capabilities (`edit_events`) and grant them to roles on activation. |
| `exclude_from_search` | opposite of `public` | Hide from the front-end search without making it private. |
| `delete_with_user` | depends on `supports` | Set `false` so deleting an author does not delete shared content. |

Custom capabilities let you give an "Event Manager" role access to events only:

```php
<?php
register_post_type(
	'acme_event',
	array(
		'public'          => true,
		'show_in_rest'    => true,
		'capability_type' => array( 'acme_event', 'acme_events' ),
		'map_meta_cap'    => true,
	)
);

// On activation: give administrators the new capabilities.
function acme_events_add_caps(): void {
	$role = get_role( 'administrator' );
	foreach ( array( 'edit_acme_events', 'edit_others_acme_events', 'publish_acme_events', 'read_private_acme_events', 'delete_acme_events', 'delete_others_acme_events', 'delete_published_acme_events', 'edit_published_acme_events' ) as $cap ) {
		$role->add_cap( $cap );
	}
}
```

## Registering a taxonomy

```php
<?php
add_action( 'init', 'acme_events_register_taxonomies' );

function acme_events_register_taxonomies(): void {
	register_taxonomy(
		'acme_event_type',
		array( 'acme_event' ),
		array(
			'labels'            => array(
				'name'          => _x( 'Event Types', 'taxonomy general name', 'acme-events' ),
				'singular_name' => _x( 'Event Type', 'taxonomy singular name', 'acme-events' ),
			),
			'hierarchical'      => true, // Checkbox UI like categories.
			'show_in_rest'      => true, // Required to show the panel in the block editor.
			'show_admin_column' => true, // Adds a column to the Events list table.
			'rewrite'           => array( 'slug' => 'event-type' ),
		)
	);

	register_taxonomy(
		'acme_city',
		array( 'acme_event' ),
		array(
			'labels'       => array(
				'name'          => __( 'Cities', 'acme-events' ),
				'singular_name' => __( 'City', 'acme-events' ),
			),
			'hierarchical' => false, // Tag-style text input.
			'show_in_rest' => true,
			'rewrite'      => array( 'slug' => 'city' ),
		)
	);
}
```

Insert default terms on activation, not on every `init`:

```php
<?php
function acme_events_insert_default_terms(): void {
	acme_events_register_taxonomies();

	foreach ( array( 'Karachi', 'Lahore', 'Islamabad' ) as $city ) {
		if ( ! term_exists( $city, 'acme_city' ) ) {
			wp_insert_term( $city, 'acme_city' );
		}
	}
}
```

## Block editor templates for a post type

The `template` argument pre-fills new posts with blocks. `template_lock` controls whether editors can change that structure: `'all'` locks everything, `'insert'` allows moving but not adding or removing, `'contentOnly'` lets editors change text and media only.

```php
<?php
add_action( 'init', 'acme_events_lock_template', 20 );

function acme_events_lock_template(): void {
	$post_type = get_post_type_object( 'acme_event' );
	if ( ! $post_type ) {
		return;
	}

	$post_type->template = array(
		array( 'core/image', array( 'sizeSlug' => 'large' ) ),
		array( 'core/heading', array( 'level' => 2, 'placeholder' => __( 'Agenda', 'acme-events' ) ) ),
		array( 'core/list' ),
		array( 'acme/event-details' ),
	);
	$post_type->template_lock = 'insert';
}
```

## Querying custom content

```php
<?php
$acme_events = new WP_Query(
	array(
		'post_type'              => 'acme_event',
		'post_status'            => 'publish',
		'posts_per_page'         => 6,
		'no_found_rows'          => true, // Skip SQL_CALC_FOUND_ROWS: no pagination needed.
		'update_post_term_cache' => true,
		'meta_key'               => 'acme_event_date',
		'orderby'                => 'meta_value',
		'order'                  => 'ASC',
		'meta_query'             => array(
			array(
				'key'     => 'acme_event_date',
				'value'   => wp_date( 'Y-m-d' ), // Today in the site's timezone, not in UTC.
				'compare' => '>=',
				'type'    => 'DATE',
			),
		),
		'tax_query'              => array(
			array(
				'taxonomy' => 'acme_city',
				'field'    => 'slug',
				'terms'    => array( 'karachi' ),
			),
		),
	)
);

if ( $acme_events->have_posts() ) {
	echo '<ul class="acme-events">';
	while ( $acme_events->have_posts() ) {
		$acme_events->the_post();
		printf(
			'<li><a href="%s">%s</a> <time datetime="%s">%s</time></li>',
			esc_url( get_permalink() ),
			esc_html( get_the_title() ),
			esc_attr( get_post_meta( get_the_ID(), 'acme_event_date', true ) ),
			esc_html( mysql2date( get_option( 'date_format' ), get_post_meta( get_the_ID(), 'acme_event_date', true ) ) )
		);
	}
	echo '</ul>';
	wp_reset_postdata(); // Restore the global $post for the rest of the template.
}
```

Rules of thumb for `WP_Query`:

- Always set `posts_per_page`. Never use `-1` on content that can grow; paginate or cap it.
- Add `no_found_rows => true` when you do not paginate, and `fields => 'ids'` when you only need IDs.
- Store dates as `Y-m-d` or `Y-m-d H:i:s` strings (or Unix timestamps with `type => NUMERIC`) so they sort and compare correctly.
- Print a stored date with `mysql2date()`, not with `wp_date( $format, strtotime( $date ) )`. `strtotime()` reads `2026-12-16` as midnight UTC and `wp_date()` converts it to the site's timezone, so a site in New York shows December 15.
- Meta queries on large sites are slow because `meta_value` is not indexed. For filters used on every page view, prefer a taxonomy.
- Use `get_posts()` for simple lists; it sets `suppress_filters => true` and `no_found_rows => true` for you.
- Never use `query_posts()`. It replaces the main query and breaks pagination and conditional tags.

## Changing the main query with pre_get_posts

To change what an archive shows, change the main query before it runs instead of running a second query in the template.

```php
<?php
add_action( 'pre_get_posts', 'acme_events_archive_query' );

function acme_events_archive_query( WP_Query $query ): void {
	if ( is_admin() || ! $query->is_main_query() ) {
		return;
	}

	if ( $query->is_post_type_archive( 'acme_event' ) || $query->is_tax( array( 'acme_event_type', 'acme_city' ) ) ) {
		$query->set( 'posts_per_page', 12 );
		$query->set( 'meta_key', 'acme_event_date' );
		$query->set( 'orderby', 'meta_value' );
		$query->set( 'order', 'ASC' );
	}
}
```

## Templates in classic and block themes

WordPress looks for the most specific template first.

| Request | Classic theme (PHP) | Block theme (HTML) |
| --- | --- | --- |
| Single event | `single-acme_event.php`, `single.php` | `templates/single-acme_event.html`, `templates/single.html` |
| Event archive | `archive-acme_event.php`, `archive.php` | `templates/archive-acme_event.html` |
| Taxonomy term | `taxonomy-acme_city-karachi.php`, `taxonomy-acme_city.php`, `taxonomy.php` | `templates/taxonomy-acme_city.html` |

A plugin can provide a default template for its post type without forcing a theme to copy files. In a classic theme, filter `template_include`; for block themes, register a template with `register_block_template()` (WordPress 6.7+):

```php
<?php
add_action( 'init', 'acme_events_register_block_template' );

function acme_events_register_block_template(): void {
	if ( ! function_exists( 'register_block_template' ) ) {
		return;
	}

	register_block_template(
		'acme-events//single-acme_event',
		array(
			'title'       => __( 'Single Event', 'acme-events' ),
			'description' => __( 'Displays a single event with its details.', 'acme-events' ),
			'post_types'  => array( 'acme_event' ),
			'content'     => '<!-- wp:template-part {"slug":"header"} /--><!-- wp:post-title /--><!-- wp:acme/event-details /--><!-- wp:post-content /--><!-- wp:template-part {"slug":"footer"} /-->',
		)
	);
}

add_filter( 'template_include', 'acme_events_classic_template' );

function acme_events_classic_template( string $template ): string {
	if ( is_singular( 'acme_event' ) && ! wp_is_block_theme() && '' === locate_template( 'single-acme_event.php' ) ) {
		return ACME_EVENTS_DIR . 'templates/single-acme_event.php';
	}
	return $template;
}
```

The theme still wins: if the theme ships `single-acme_event.php` or `templates/single-acme_event.html`, or the user customised the template in the Site Editor, that version is used.

## Rewrite rules and permalinks

Rewrite rules are cached in the `rewrite_rules` option. After you add or change a post type slug, taxonomy slug or custom rewrite rule, the cache must be rebuilt.

- Call `flush_rewrite_rules()` **only** on activation and deactivation, after registering the post type. Flushing on every `init` is slow and is a known cause of production slowdowns.
- During development, visiting **Settings > Permalinks** flushes the rules, and `wp rewrite flush` does it from the command line.
- A 404 on a new post type URL almost always means the rules were not flushed or the slug conflicts with a page of the same name.

```php
<?php
// Custom rule: /events/calendar/2026/12/ shows the calendar for that month.
add_action( 'init', 'acme_events_rewrite_rules' );

function acme_events_rewrite_rules(): void {
	add_rewrite_rule(
		'^events/calendar/([0-9]{4})/([0-9]{2})/?$',
		'index.php?post_type=acme_event&acme_year=$matches[1]&acme_month=$matches[2]',
		'top'
	);
}

add_filter( 'query_vars', 'acme_events_query_vars' );

function acme_events_query_vars( array $vars ): array {
	$vars[] = 'acme_year';
	$vars[] = 'acme_month';
	return $vars;
}

// Read the values safely in pre_get_posts or a template.
$acme_year  = absint( get_query_var( 'acme_year' ) );
$acme_month = absint( get_query_var( 'acme_month' ) );
```

## Checklist

- [ ] Post types and taxonomies register on `init` with prefixed slugs under the length limits.
- [ ] `show_in_rest` is `true` for anything edited in the block editor.
- [ ] `supports` includes `custom-fields` when meta is edited in the editor.
- [ ] Rewrite rules flush only on activation and deactivation.
- [ ] Queries set `posts_per_page`, use `no_found_rows` when there is no pagination and call `wp_reset_postdata()` after custom loops.
- [ ] Archive changes use `pre_get_posts` with `is_main_query()`, not a second query in the template.
- [ ] Frequently filtered attributes are taxonomies, not meta fields.
