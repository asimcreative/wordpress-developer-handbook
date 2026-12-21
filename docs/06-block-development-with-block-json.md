# Block Development with block.json

Blocks are the unit of content and layout in modern WordPress. A block is described by a `block.json` file that tells WordPress its name, attributes, supports, scripts and styles, and the same file is read by PHP on the server and by JavaScript in the editor. This chapter walks through scaffolding, the metadata file, static and dynamic blocks, block supports, the Interactivity API for front-end behaviour and registering many blocks efficiently.

[Back to the handbook](../README.md#chapters) | Previous: [REST API](05-rest-api.md) | Next: [theme.json and Block Themes](07-theme-json-and-block-themes.md)

## Contents

- [Scaffolding a block](#scaffolding-a-block)
- [Anatomy of block.json](#anatomy-of-blockjson)
- [Registering blocks in PHP](#registering-blocks-in-php)
- [The editor component](#the-editor-component)
- [Static vs dynamic blocks](#static-vs-dynamic-blocks)
- [A dynamic block with render.php](#a-dynamic-block-with-renderphp)
- [Block supports instead of custom controls](#block-supports-instead-of-custom-controls)
- [Front-end behaviour with the Interactivity API](#front-end-behaviour-with-the-interactivity-api)
- [Block variations, styles and patterns](#block-variations-styles-and-patterns)
- [Deprecations and validation errors](#deprecations-and-validation-errors)
- [Checklist](#checklist)

## Scaffolding a block

`@wordpress/create-block` creates a plugin with a block, a build setup based on `@wordpress/scripts` and sensible defaults.

```bash
# A plugin with one dynamic block (render.php).
npx @wordpress/create-block@latest event-details --namespace acme --variant dynamic

# Interactive block that uses the Interactivity API.
npx @wordpress/create-block@latest event-countdown --template @wordpress/create-block-interactive-template

cd event-details
npm start          # Watch and rebuild while you work.
npm run build      # Production build into build/.
npm run plugin-zip # Zip for distribution.
```

For several blocks in one plugin, keep one folder per block under `src/` and build them all at once:

```bash
npx wp-scripts build --blocks-manifest   # Also writes build/blocks-manifest.php
```

## Anatomy of block.json

```json
{
  "$schema": "https://schemas.wp.org/trunk/block.json",
  "apiVersion": 3,
  "name": "acme/event-details",
  "version": "1.0.0",
  "title": "Event Details",
  "category": "widgets",
  "icon": "calendar-alt",
  "description": "Shows the date, venue and seats left for the current event.",
  "keywords": [ "event", "date", "venue" ],
  "textdomain": "acme-events",
  "attributes": {
    "showSeats": { "type": "boolean", "default": true },
    "label": { "type": "string", "default": "" }
  },
  "usesContext": [ "postId", "postType" ],
  "supports": {
    "html": false,
    "align": [ "wide", "full" ],
    "color": { "background": true, "text": true, "link": true },
    "spacing": { "margin": true, "padding": true },
    "typography": { "fontSize": true, "lineHeight": true }
  },
  "editorScript": "file:./index.js",
  "editorStyle": "file:./index.css",
  "style": "file:./style-index.css",
  "render": "file:./render.php"
}
```

What each part does:

- **`apiVersion: 3`**: required for blocks to work in the iframed editor. Always use 3 for new blocks.
- **`name`**: `namespace/block-name`, lowercase. Never change it after release: saved content refers to it.
- **`attributes`**: the block's data. Without a `source`, values are saved in the block comment delimiter. With `source` (`html`, `text`, `attribute`), they are parsed from the saved HTML.
- **`usesContext`**: read values provided by parent blocks, such as `postId` inside a Query Loop.
- **`supports`**: opt into core design tools. See [Block supports](#block-supports-instead-of-custom-controls).
- **Assets**: `editorScript` (editor only), `script` (editor and front end), `viewScript` (front end only, classic script), `viewScriptModule` (front end, ES module, WordPress 6.5+), `editorStyle`, `style` (both), `viewStyle` (front end only). WordPress only enqueues front-end assets on pages where the block is present.
- **`render`**: a PHP file that renders the block on the server. Its presence makes the block dynamic.

Point your editor at the `$schema` URL for autocompletion and validation. Avoid keys that start with `__experimental` unless there is no stable alternative: they can change between releases.

## Registering blocks in PHP

Register on `init` by pointing at the folder (or file) that contains `block.json`. WordPress reads the metadata, registers the scripts and styles listed there and wires the `render` file.

```php
<?php
add_action( 'init', 'acme_events_register_blocks' );

function acme_events_register_blocks(): void {
	register_block_type( __DIR__ . '/build/event-details' );
}
```

With many blocks, reading every `block.json` on every request costs time. WordPress 6.7 added a metadata collection and WordPress 6.8 a one-call helper that reads a PHP manifest created by `wp-scripts build --blocks-manifest`:

```php
<?php
add_action( 'init', 'acme_events_register_block_collection' );

function acme_events_register_block_collection(): void {
	$build    = __DIR__ . '/build';
	$manifest = $build . '/blocks-manifest.php';

	if ( function_exists( 'wp_register_block_types_from_metadata_collection' ) ) {
		// WordPress 6.8+.
		wp_register_block_types_from_metadata_collection( $build, $manifest );
		return;
	}

	if ( function_exists( 'wp_register_block_metadata_collection' ) ) {
		// WordPress 6.7.
		wp_register_block_metadata_collection( $build, $manifest );
	}

	foreach ( array_keys( require $manifest ) as $block_type ) {
		register_block_type( $build . '/' . $block_type );
	}
}
```

## The editor component

The `edit` function renders the block in the editor. `useBlockProps()` must be applied to the wrapper so the editor can add its classes, selection behaviour and the styles from block supports.

```js
import { registerBlockType } from '@wordpress/blocks';
import { useBlockProps, InspectorControls } from '@wordpress/block-editor';
import { PanelBody, ToggleControl, TextControl } from '@wordpress/components';
import { useEntityProp } from '@wordpress/core-data';
import { __ } from '@wordpress/i18n';
import metadata from './block.json';
import './style.scss';

function Edit( { attributes, setAttributes, context: { postType, postId } } ) {
	const { showSeats, label } = attributes;
	const [ meta ] = useEntityProp( 'postType', postType, 'meta', postId );

	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( 'Settings', 'acme-events' ) }>
					<ToggleControl
						label={ __( 'Show seats left', 'acme-events' ) }
						checked={ showSeats }
						onChange={ ( value ) => setAttributes( { showSeats: value } ) }
						__nextHasNoMarginBottom
					/>
					<TextControl
						label={ __( 'Label', 'acme-events' ) }
						value={ label }
						onChange={ ( value ) => setAttributes( { label: value } ) }
						__nextHasNoMarginBottom
					/>
				</PanelBody>
			</InspectorControls>
			<div { ...useBlockProps() }>
				<strong>{ label || __( 'Date', 'acme-events' ) }:</strong>{ ' ' }
				{ meta?.acme_event_date || __( 'Not set', 'acme-events' ) }
			</div>
		</>
	);
}

registerBlockType( metadata.name, {
	edit: Edit,
	// Dynamic block: nothing is saved in post content except the comment delimiter.
	save: () => null,
} );
```

Import dependencies from `@wordpress/*` packages. `@wordpress/scripts` maps them to the global `wp.*` scripts and writes an `index.asset.php` file with the dependency list and a version hash, which `register_block_type()` uses for cache busting.

## Static vs dynamic blocks

| | Static block | Dynamic block |
| --- | --- | --- |
| Markup | Produced by `save()` in JavaScript and stored in post content | Produced by PHP (`render.php` or `render_callback`) on every request |
| Good for | Content that does not change after saving (callouts, buttons, layout) | Data that changes (latest posts, prices, seats left, user-specific output) |
| Changing markup later | Needs a [deprecation](#deprecations-and-validation-errors) or the editor shows "This block contains unexpected or invalid content" | Just change the PHP |
| Works if the plugin is removed | The saved HTML still displays | Nothing renders |

A common middle ground is a static block whose `save()` returns `<InnerBlocks.Content />` and a dynamic wrapper, or a dynamic block that renders saved inner blocks with `$content`.

## A dynamic block with render.php

WordPress passes three variables to `render.php`: `$attributes`, `$content` (saved inner blocks) and `$block` (the `WP_Block` instance with `context`). Escape everything; the block can appear anywhere, including inside a Query Loop.

```php
<?php
/**
 * Render the acme/event-details block.
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Inner block markup.
 * @var WP_Block $block      Block instance.
 */

defined( 'ABSPATH' ) || exit;

$acme_post_id = isset( $block->context['postId'] ) ? (int) $block->context['postId'] : get_the_ID();
if ( ! $acme_post_id || 'acme_event' !== get_post_type( $acme_post_id ) ) {
	return;
}

$acme_date  = get_post_meta( $acme_post_id, 'acme_event_date', true );
$acme_seats = (int) get_post_meta( $acme_post_id, 'acme_event_seats', true );
$acme_label = '' !== $attributes['label'] ? $attributes['label'] : __( 'Date', 'acme-events' );
?>
<div <?php echo get_block_wrapper_attributes( array( 'class' => 'acme-event-details' ) ); ?>>
	<p>
		<strong><?php echo esc_html( $acme_label ); ?>:</strong>
		<?php if ( $acme_date ) : ?>
			<time datetime="<?php echo esc_attr( $acme_date ); ?>"><?php echo esc_html( mysql2date( get_option( 'date_format' ), $acme_date ) ); ?></time>
		<?php else : ?>
			<?php esc_html_e( 'To be announced', 'acme-events' ); ?>
		<?php endif; ?>
	</p>
	<?php if ( ! empty( $attributes['showSeats'] ) ) : ?>
		<p class="acme-event-details__seats">
			<?php
			/* translators: %d: number of seats left. */
			echo esc_html( sprintf( _n( '%d seat left', '%d seats left', $acme_seats, 'acme-events' ), $acme_seats ) );
			?>
		</p>
	<?php endif; ?>
</div>
```

`get_block_wrapper_attributes()` returns the class names and inline styles created by block supports (colors, spacing, typography) and is already escaped. Always use it on the outer element of dynamic blocks.

## Block supports instead of custom controls

Block supports give your block the same color, typography, spacing, border, dimension and layout tools as core blocks, respect the theme's `theme.json` presets and need no custom code. Prefer them to custom `ColorPalette` or `RangeControl` attributes.

| Support | What it adds |
| --- | --- |
| `align`, `alignWide` | Wide and full alignment toolbar |
| `color` | Text, background, link, gradient pickers using theme presets |
| `typography` | Font size, line height, font family and more |
| `spacing` | Margin, padding, block gap |
| `dimensions` | Min height, aspect ratio |
| `layout` | Flow, flex, grid or constrained layout for inner blocks |
| `anchor` | HTML anchor (`id`) field |
| `interactivity` | Declares that the block uses the Interactivity API (`"interactivity": true`) |
| `html: false` | Removes "Edit as HTML", which prevents broken markup |
| `multiple: false` | Only one instance per post |
| `lock: false` | Hides the lock UI for this block |

## Front-end behaviour with the Interactivity API

The Interactivity API (WordPress 6.5+) is the standard way to add front-end interactivity to blocks: server-rendered HTML with `data-wp-*` directives and a small store in an ES module. It works with client-side navigation and with other blocks on the page, and it does not need React on the front end.

`block.json`:

```json
{
  "$schema": "https://schemas.wp.org/trunk/block.json",
  "apiVersion": 3,
  "name": "acme/event-countdown",
  "title": "Event Countdown",
  "category": "widgets",
  "textdomain": "acme-events",
  "supports": { "interactivity": true },
  "attributes": { "date": { "type": "string", "default": "" } },
  "editorScript": "file:./index.js",
  "viewScriptModule": "file:./view.js",
  "render": "file:./render.php"
}
```

`render.php`:

```php
<?php
defined( 'ABSPATH' ) || exit;

// "2027-01-10 18:00" means 18:00 where the site is. strtotime() would read it as UTC.
$acme_date   = $attributes['date'] ?? '';
$acme_target = '' !== $acme_date ? date_create_immutable( $acme_date, wp_timezone() ) : false;
if ( ! $acme_target ) {
	return;
}

$acme_context = array(
	'target' => $acme_target->getTimestamp() * 1000, // Milliseconds for JavaScript.
	'label'  => '',
);
?>
<div
	<?php echo get_block_wrapper_attributes(); ?>
	data-wp-interactive="acme/event-countdown"
	<?php echo wp_interactivity_data_wp_context( $acme_context ); ?>
	data-wp-init="callbacks.start"
>
	<p aria-live="polite" data-wp-text="context.label"></p>
</div>
```

`view.js`:

```js
import { store, getContext } from '@wordpress/interactivity';

function format( ms ) {
	if ( ms <= 0 ) {
		return 'The event has started';
	}
	const days = Math.floor( ms / 86400000 );
	const hours = Math.floor( ( ms % 86400000 ) / 3600000 );
	return `${ days } days, ${ hours } hours to go`;
}

store( 'acme/event-countdown', {
	callbacks: {
		start() {
			const context = getContext();
			const tick = () => {
				context.label = format( context.target - Date.now() );
			};
			tick();
			const id = setInterval( tick, 60000 );
			return () => clearInterval( id ); // Cleanup when the element is removed.
		},
	},
} );
```

## Block variations, styles and patterns

Before writing a new block, check whether a variation, a style or a pattern is enough.

```php
<?php
// A block style adds a CSS class option to an existing block.
register_block_style(
	'core/button',
	array(
		'name'         => 'acme-whatsapp',
		'label'        => __( 'WhatsApp', 'acme-events' ),
		'inline_style' => '.wp-block-button.is-style-acme-whatsapp .wp-block-button__link { background:#25d366; color:#fff; }',
	)
);

// A pattern is a reusable group of blocks users can insert and edit.
register_block_pattern(
	'acme-events/event-hero',
	array(
		'title'      => __( 'Event hero', 'acme-events' ),
		'categories' => array( 'featured' ),
		'postTypes'  => array( 'acme_event' ),
		'content'    => '<!-- wp:cover {"dimRatio":60,"minHeight":420} --><div class="wp-block-cover" style="min-height:420px"><span aria-hidden="true" class="wp-block-cover__background has-background-dim-60 has-background-dim"></span><div class="wp-block-cover__inner-container"><!-- wp:post-title {"level":1} /--><!-- wp:acme/event-details /--></div></div><!-- /wp:cover -->',
	)
);
```

Block themes can put patterns in a `patterns/` folder as PHP files with a header comment, and WordPress registers them automatically. Block variations (`registerBlockVariation()` in JavaScript, or the `variations` key in `block.json`) create a preconfigured version of a block, for example a Query Loop that already lists upcoming events.

## Deprecations and validation errors

For static blocks, the editor re-runs `save()` and compares the result with the stored HTML. If they differ, it shows a validation error. When you change `save()` or attributes, keep the old version in `deprecated` so existing content migrates silently.

```js
import { registerBlockType } from '@wordpress/blocks';
import { useBlockProps, RichText } from '@wordpress/block-editor';
import metadata from './block.json';
import Edit from './edit';

const v1 = {
	attributes: {
		message: { type: 'string', source: 'html', selector: 'p' },
	},
	save( { attributes } ) {
		return <p { ...useBlockProps.save() }>{ attributes.message }</p>;
	},
};

registerBlockType( metadata.name, {
	edit: Edit,
	save( { attributes } ) {
		return (
			<div { ...useBlockProps.save( { className: 'acme-notice' } ) }>
				<RichText.Content tagName="p" value={ attributes.message } />
			</div>
		);
	},
	deprecated: [ v1 ],
} );
```

Dynamic blocks avoid most of this: their saved content is only the comment delimiter, so changing the PHP output never invalidates posts.

## Checklist

- [ ] Every block has a `block.json` with `apiVersion: 3`, a prefixed `name` and a `textdomain`.
- [ ] Blocks are registered on `init` from metadata; plugins with many blocks use the blocks manifest.
- [ ] The editor wrapper uses `useBlockProps()`; dynamic blocks use `get_block_wrapper_attributes()`.
- [ ] Data that changes after saving is rendered dynamically with `render.php`.
- [ ] Colors, typography and spacing use block supports, not custom attributes.
- [ ] Front-end behaviour uses the Interactivity API or a `viewScriptModule`, loaded only where the block appears.
- [ ] Changes to a static block's `save()` ship with a deprecation.
- [ ] Everything printed in `render.php` is escaped.
