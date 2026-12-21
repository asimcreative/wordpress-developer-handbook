# Metadata, Options and Settings

WordPress stores extra data in two places: metadata attached to a post, term, user or comment, and options for site-wide values. Registering both properly gives you sanitizing, type safety, REST API access and block editor support for free. This chapter covers `register_post_meta()`, meta boxes for the classic case, the options API and autoloading, and a complete settings page built with the Settings API.

[Back to the handbook](../README.md#chapters) | Previous: [Custom Post Types and Taxonomies](03-custom-post-types-and-taxonomies.md) | Next: [REST API](05-rest-api.md)

## Contents

- [Meta or option or custom table](#meta-or-option-or-custom-table)
- [Registering post meta](#registering-post-meta)
- [Reading and writing meta](#reading-and-writing-meta)
- [Editing meta in the block editor](#editing-meta-in-the-block-editor)
- [Classic meta boxes](#classic-meta-boxes)
- [The options API and autoload](#the-options-api-and-autoload)
- [A settings page with the Settings API](#a-settings-page-with-the-settings-api)
- [Checklist](#checklist)

## Meta or option or custom table

| Data | Store it in |
| --- | --- |
| Belongs to one post, term, user or comment (event date, user phone) | Metadata |
| One value for the whole site (API key, feature switch) | An option, grouped into one array per plugin |
| Many rows, queried by several columns, not editorial (logs, bookings, analytics) | A custom table created with `dbDelta()` |
| Expensive, temporary, can be rebuilt | A transient (see [Performance](09-performance.md#transients-and-the-object-cache)) |

## Registering post meta

`register_post_meta()` declares the type, the default, how the value is sanitized, who may edit it and whether it appears in the REST API. Register it on `init`.

```php
<?php
add_action( 'init', 'acme_events_register_meta' );

function acme_events_register_meta(): void {
	register_post_meta(
		'acme_event',
		'acme_event_date',
		array(
			'type'              => 'string',
			'description'       => __( 'Event date in Y-m-d format.', 'acme-events' ),
			'single'            => true,
			'default'           => '',
			'show_in_rest'      => true,
			'sanitize_callback' => 'acme_events_sanitize_date',
			'auth_callback'     => function () {
				return current_user_can( 'edit_posts' );
			},
			'revisions_enabled' => true, // WordPress 6.4+: keep meta in revisions.
		)
	);

	register_post_meta(
		'acme_event',
		'acme_event_seats',
		array(
			'type'              => 'integer',
			'single'            => true,
			'default'           => 0,
			'show_in_rest'      => true,
			'sanitize_callback' => 'absint',
		)
	);

	// Arrays and objects need a schema when exposed in REST.
	register_post_meta(
		'acme_event',
		'acme_event_speakers',
		array(
			'type'         => 'array',
			'single'       => true,
			'default'      => array(),
			'show_in_rest' => array(
				'schema' => array(
					'type'  => 'array',
					'items' => array(
						'type'       => 'object',
						'properties' => array(
							'name' => array( 'type' => 'string' ),
							'role' => array( 'type' => 'string' ),
						),
					),
				),
			),
		)
	);
}

function acme_events_sanitize_date( $value ): string {
	$date = DateTimeImmutable::createFromFormat( '!Y-m-d', (string) $value );
	// Comparing with the input refuses 2026-02-31, which PHP would turn into 2026-03-03.
	return $date && $date->format( 'Y-m-d' ) === $value ? $value : '';
}
```

Meta keys that start with `_` are protected: they are hidden from the Custom Fields panel and, without an `auth_callback`, cannot be edited through the REST API.

## Reading and writing meta

```php
<?php
$acme_post_id = 42;

// Single value. Returns the registered default (or '') when missing.
$acme_date = get_post_meta( $acme_post_id, 'acme_event_date', true );

// All values for a non-single key.
$acme_tags = get_post_meta( $acme_post_id, 'acme_event_tag', false );

// Insert or update. Returns false if the value did not change.
update_post_meta( $acme_post_id, 'acme_event_seats', 120 );

// Add one more value for a multi-value key.
add_post_meta( $acme_post_id, 'acme_event_tag', 'laravel' );

// Delete.
delete_post_meta( $acme_post_id, 'acme_event_tag', 'laravel' );

// The same functions exist for terms, users and comments.
update_user_meta( get_current_user_id(), 'acme_phone', '0300 0000000' );
$acme_color = get_term_meta( 7, 'acme_color', true );
```

Meta for every post in a `WP_Query` result is loaded in one query and cached (`update_post_meta_cache` defaults to `true`), so calling `get_post_meta()` inside the loop is cheap. Calling it for posts you did not query is one query each; use `update_meta_cache( 'post', $ids )` first when you loop over IDs.

## Editing meta in the block editor

Registered meta with `show_in_rest` can be edited from JavaScript with the `useEntityProp` hook. This sidebar panel edits the event date:

```js
import { registerPlugin } from '@wordpress/plugins';
import { PluginDocumentSettingPanel } from '@wordpress/editor';
import { TextControl } from '@wordpress/components';
import { useEntityProp } from '@wordpress/core-data';
import { useSelect } from '@wordpress/data';
import { __ } from '@wordpress/i18n';

function EventDatePanel() {
	const postType = useSelect( ( select ) => select( 'core/editor' ).getCurrentPostType(), [] );
	const [ meta, setMeta ] = useEntityProp( 'postType', postType, 'meta' );

	if ( postType !== 'acme_event' ) {
		return null;
	}

	return (
		<PluginDocumentSettingPanel name="acme-event-date" title={ __( 'Event details', 'acme-events' ) }>
			<TextControl
				type="date"
				label={ __( 'Date', 'acme-events' ) }
				value={ meta?.acme_event_date ?? '' }
				onChange={ ( value ) => setMeta( { ...meta, acme_event_date: value } ) }
				__nextHasNoMarginBottom
			/>
		</PluginDocumentSettingPanel>
	);
}

registerPlugin( 'acme-event-date', { render: EventDatePanel } );
```

Since WordPress 6.5 you can also show meta inside core blocks without writing a custom block by using the Block Bindings API. A paragraph bound to `core/post-meta` renders the value of `acme_event_date`:

```html
<!-- wp:paragraph {"metadata":{"bindings":{"content":{"source":"core/post-meta","args":{"key":"acme_event_date"}}}}} -->
<p></p>
<!-- /wp:paragraph -->
```

## Classic meta boxes

Meta boxes still work in the block editor and are the simplest option when you do not want a JavaScript build. They need a nonce and a capability check when saving (see [Security](08-security-nonces-escaping-and-sanitizing.md#nonces-protect-intent)).

```php
<?php
add_action( 'add_meta_boxes_acme_event', 'acme_events_add_meta_box' );

function acme_events_add_meta_box(): void {
	add_meta_box( 'acme-event-details', __( 'Event details', 'acme-events' ), 'acme_events_render_meta_box', 'acme_event', 'side' );
}

function acme_events_render_meta_box( WP_Post $post ): void {
	wp_nonce_field( 'acme_event_save_' . $post->ID, 'acme_event_nonce' );
	$seats = (int) get_post_meta( $post->ID, 'acme_event_seats', true );
	?>
	<p>
		<label for="acme-event-seats"><?php esc_html_e( 'Seats', 'acme-events' ); ?></label>
		<input type="number" min="0" id="acme-event-seats" name="acme_event_seats" value="<?php echo esc_attr( $seats ); ?>" class="widefat">
	</p>
	<?php
}

add_action( 'save_post_acme_event', 'acme_events_save_meta_box' );

function acme_events_save_meta_box( int $post_id ): void {
	if ( ! isset( $_POST['acme_event_nonce'] ) ) {
		return;
	}
	if ( ! wp_verify_nonce( sanitize_text_field( wp_unslash( $_POST['acme_event_nonce'] ) ), 'acme_event_save_' . $post_id ) ) {
		return;
	}
	if ( defined( 'DOING_AUTOSAVE' ) && DOING_AUTOSAVE ) {
		return;
	}
	if ( ! current_user_can( 'edit_post', $post_id ) ) {
		return;
	}
	if ( isset( $_POST['acme_event_seats'] ) ) {
		update_post_meta( $post_id, 'acme_event_seats', absint( wp_unslash( $_POST['acme_event_seats'] ) ) );
	}
}
```

## The options API and autoload

Options marked to autoload are loaded into memory on every request in one query. That is fast for small values and a performance problem for large ones.

```php
<?php
// Group settings into one array instead of ten separate options.
$acme_defaults = array(
	'per_page'      => 10,
	'currency'      => 'PKR',
	'show_past'     => false,
	'whatsapp_from' => '',
);
$acme_settings = wp_parse_args( get_option( 'acme_events_settings', array() ), $acme_defaults );

// Third argument: autoload. Pass false for values that are not needed on every page.
update_option( 'acme_events_settings', $acme_settings, true );
update_option( 'acme_events_import_log', array( 'rows' => 5000 ), false );

// Change autoload for existing options in bulk (WordPress 6.4+).
wp_set_options_autoload( array( 'acme_events_import_log', 'acme_events_cache_index' ), false );
```

Since WordPress 6.6 the `autoload` column uses `on`, `off`, `auto`, `auto-on` and `auto-off`. When you do not pass a value, WordPress decides, and very large options are no longer autoloaded automatically. Site Health reports when the total size of autoloaded options is too large. Pass an explicit `true` or `false` for every option you create so the behaviour does not depend on the size of the value.

## A settings page with the Settings API

The Settings API handles the form, the nonce, the capability check and saving. You register the setting with a sanitize callback and describe sections and fields.

```php
<?php
add_action( 'admin_menu', 'acme_events_settings_menu' );
add_action( 'admin_init', 'acme_events_settings_init' );

function acme_events_settings_menu(): void {
	add_options_page(
		__( 'Acme Events', 'acme-events' ),
		__( 'Acme Events', 'acme-events' ),
		'manage_options',
		'acme-events',
		'acme_events_render_settings_page'
	);
}

function acme_events_settings_init(): void {
	register_setting(
		'acme_events', // Option group, used by settings_fields().
		'acme_events_settings',
		array(
			'type'              => 'object',
			'sanitize_callback' => 'acme_events_sanitize_settings',
			'default'           => array(
				'per_page' => 10,
				'currency' => 'PKR',
			),
		)
	);

	add_settings_section( 'acme_events_display', __( 'Display', 'acme-events' ), '__return_false', 'acme-events' );

	add_settings_field(
		'acme_events_per_page',
		__( 'Events per page', 'acme-events' ),
		'acme_events_render_per_page_field',
		'acme-events',
		'acme_events_display',
		array( 'label_for' => 'acme_events_per_page' )
	);
}

function acme_events_sanitize_settings( $input ): array {
	$input = is_array( $input ) ? $input : array();

	return array(
		'per_page' => min( 50, max( 1, absint( $input['per_page'] ?? 10 ) ) ),
		'currency' => in_array( $input['currency'] ?? '', array( 'PKR', 'USD', 'AED' ), true ) ? $input['currency'] : 'PKR',
	);
}

function acme_events_render_per_page_field(): void {
	$settings = get_option( 'acme_events_settings' );
	printf(
		'<input type="number" min="1" max="50" id="acme_events_per_page" name="acme_events_settings[per_page]" value="%d" class="small-text">',
		(int) ( $settings['per_page'] ?? 10 )
	);
}

function acme_events_render_settings_page(): void {
	if ( ! current_user_can( 'manage_options' ) ) {
		return;
	}
	?>
	<div class="wrap">
		<h1><?php echo esc_html( get_admin_page_title() ); ?></h1>
		<form action="options.php" method="post">
			<?php
			settings_fields( 'acme_events' );
			do_settings_sections( 'acme-events' );
			submit_button();
			?>
		</form>
	</div>
	<?php
}
```

Settings registered with `show_in_rest => true` (and a schema for objects) are also available at `/wp-json/wp/v2/settings` for users with `manage_options`, which is how a React settings page built with `@wordpress/components` reads and saves them.

## Checklist

- [ ] Every meta key is registered with `register_post_meta()` (or `register_term_meta()`, `register_meta()`) with a type, default and sanitize callback.
- [ ] Meta exposed in REST has an `auth_callback`; arrays and objects have a schema.
- [ ] Meta box saves check the nonce, autosave and `current_user_can( 'edit_post', $post_id )`.
- [ ] Plugin settings live in one prefixed option array with defaults applied by `wp_parse_args()`.
- [ ] Every `add_option()` and `update_option()` call passes an explicit autoload value; large or rarely used options are not autoloaded.
- [ ] Settings pages use `register_setting()` with a sanitize callback that whitelists keys and values.
