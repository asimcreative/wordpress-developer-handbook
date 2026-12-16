# theme.json and Block Themes

`theme.json` is the single configuration file for a theme's design system: color palette, fonts, font sizes, spacing scale, layout widths and the default styles of every element and block. Block themes add HTML templates and template parts that users can edit in the Site Editor. This chapter covers `theme.json` version 3 (WordPress 6.6+), a minimal block theme, style variations, using `theme.json` in classic themes and the CSS custom properties WordPress creates from it.

[Back to the handbook](../README.md#chapters) | Previous: [Block Development with block.json](06-block-development-with-block-json.md) | Next: [Security: Nonces, Escaping and Sanitizing](08-security-nonces-escaping-and-sanitizing.md)

## Contents

- [What theme.json controls](#what-themejson-controls)
- [A complete theme.json](#a-complete-themejson)
- [Settings: presets and what users may change](#settings-presets-and-what-users-may-change)
- [Styles: elements and blocks](#styles-elements-and-blocks)
- [CSS custom properties from presets](#css-custom-properties-from-presets)
- [Minimal block theme structure](#minimal-block-theme-structure)
- [Templates and template parts](#templates-and-template-parts)
- [Style variations and section styles](#style-variations-and-section-styles)
- [theme.json in classic and child themes](#themejson-in-classic-and-child-themes)
- [Checklist](#checklist)

## What theme.json controls

| Key | Purpose |
| --- | --- |
| `version` | Schema version. Use `3` (WordPress 6.6+). |
| `settings` | Which design tools appear in the editor and the presets they offer (palette, font sizes, spacing scale). |
| `styles` | Default styles for the site, for elements (`link`, `button`, `heading`, `h1`...`h6`) and for individual blocks. |
| `customTemplates` | Extra page templates users can choose, such as "Page without title". |
| `templateParts` | Declares template parts (header, footer, sidebar) and their area. |
| `patterns` | Patterns from the WordPress.org directory to register by slug. |

Values in `theme.json` merge in layers: WordPress core defaults, then the theme (and parent theme), then the user's changes from **Styles** in the Site Editor. User changes are stored in the database and win over the file.

## A complete theme.json

```json
{
  "$schema": "https://schemas.wp.org/wp/6.6/theme.json",
  "version": 3,
  "settings": {
    "appearanceTools": true,
    "useRootPaddingAwareAlignments": true,
    "layout": {
      "contentSize": "720px",
      "wideSize": "1200px"
    },
    "color": {
      "defaultPalette": false,
      "defaultGradients": false,
      "custom": true,
      "palette": [
        { "slug": "base", "name": "Base", "color": "#ffffff" },
        { "slug": "contrast", "name": "Contrast", "color": "#111827" },
        { "slug": "primary", "name": "Primary", "color": "#01411c" },
        { "slug": "accent", "name": "Accent", "color": "#f59e0b" },
        { "slug": "muted", "name": "Muted", "color": "#f3f4f6" }
      ]
    },
    "typography": {
      "fluid": true,
      "defaultFontSizes": false,
      "fontFamilies": [
        {
          "slug": "body",
          "name": "Inter",
          "fontFamily": "Inter, system-ui, sans-serif",
          "fontFace": [
            {
              "fontFamily": "Inter",
              "fontWeight": "400 700",
              "fontStyle": "normal",
              "fontDisplay": "swap",
              "src": [ "file:./assets/fonts/inter-variable.woff2" ]
            }
          ]
        },
        {
          "slug": "urdu",
          "name": "Noto Nastaliq Urdu",
          "fontFamily": "\"Noto Nastaliq Urdu\", serif"
        }
      ],
      "fontSizes": [
        { "slug": "small", "name": "Small", "size": "0.875rem", "fluid": false },
        { "slug": "medium", "name": "Medium", "size": "1.125rem", "fluid": { "min": "1rem", "max": "1.125rem" } },
        { "slug": "large", "name": "Large", "size": "1.75rem", "fluid": { "min": "1.375rem", "max": "1.75rem" } },
        { "slug": "x-large", "name": "Extra Large", "size": "2.75rem", "fluid": { "min": "2rem", "max": "2.75rem" } }
      ]
    },
    "spacing": {
      "units": [ "px", "rem", "%", "vw" ],
      "defaultSpacingSizes": false,
      "spacingSizes": [
        { "slug": "20", "name": "Small", "size": "0.5rem" },
        { "slug": "40", "name": "Medium", "size": "1rem" },
        { "slug": "60", "name": "Large", "size": "clamp(1.5rem, 4vw, 2.5rem)" },
        { "slug": "80", "name": "Extra Large", "size": "clamp(2.5rem, 8vw, 5rem)" }
      ]
    },
    "blocks": {
      "core/button": {
        "color": { "palette": [ { "slug": "whatsapp", "name": "WhatsApp", "color": "#25d366" } ] }
      }
    }
  },
  "styles": {
    "color": {
      "background": "var(--wp--preset--color--base)",
      "text": "var(--wp--preset--color--contrast)"
    },
    "typography": {
      "fontFamily": "var(--wp--preset--font-family--body)",
      "fontSize": "var(--wp--preset--font-size--medium)",
      "lineHeight": "1.6"
    },
    "spacing": {
      "blockGap": "var(--wp--preset--spacing--40)",
      "padding": {
        "left": "var(--wp--preset--spacing--40)",
        "right": "var(--wp--preset--spacing--40)"
      }
    },
    "elements": {
      "link": {
        "color": { "text": "var(--wp--preset--color--primary)" },
        ":hover": { "typography": { "textDecoration": "none" } },
        ":focus-visible": { "outline": { "width": "2px", "style": "solid", "color": "var(--wp--preset--color--accent)" } }
      },
      "heading": {
        "typography": { "fontWeight": "700", "lineHeight": "1.2" }
      },
      "button": {
        "color": {
          "background": "var(--wp--preset--color--primary)",
          "text": "var(--wp--preset--color--base)"
        },
        "border": { "radius": "6px" },
        ":hover": { "color": { "background": "var(--wp--preset--color--contrast)" } }
      }
    },
    "blocks": {
      "core/quote": {
        "border": { "left": { "color": "var(--wp--preset--color--accent)", "width": "4px", "style": "solid" } },
        "spacing": { "padding": { "left": "var(--wp--preset--spacing--40)" } }
      },
      "core/navigation": {
        "typography": { "fontSize": "var(--wp--preset--font-size--small)" }
      }
    }
  },
  "templateParts": [
    { "name": "header", "title": "Header", "area": "header" },
    { "name": "footer", "title": "Footer", "area": "footer" }
  ],
  "customTemplates": [
    { "name": "page-no-title", "title": "Page without title", "postTypes": [ "page" ] }
  ]
}
```

## Settings: presets and what users may change

- **`appearanceTools: true`** turns on border, link color, margin, padding, block gap, min height and other design tools at once. Turn individual tools off afterwards if you need to.
- **Presets** (`palette`, `fontSizes`, `spacingSizes`, `fontFamilies`, `gradients`, `shadow.presets`) become the choices in the editor. Keep them short: five to eight colors and four to six sizes is easier for editors than twenty.
- **`defaultPalette`, `defaultFontSizes`, `defaultSpacingSizes`** set to `false` hide the core presets so only your design system shows.
- **Lock down** a tool by setting it to `false`, globally or per block: `"color": { "custom": false }` removes the free color picker, `"typography": { "customFontSize": false }` removes free font sizes.
- **Fluid typography** (`typography.fluid`) creates `clamp()` values from each size's `min` and `max`, so headings scale with the viewport without media queries.
- **Font files** listed in `fontFace` are loaded by WordPress with the right `@font-face` rules on the front end and in the editor. Ship fonts with the theme for privacy and speed instead of loading them from a third-party CDN.

Version 3 added `defaultFontSizes` and `defaultSpacingSizes` and changed how theme presets interact with core presets that use the same slugs. When migrating a version 2 file, set those two keys explicitly and compare the font size and spacing controls in the editor before and after.

## Styles: elements and blocks

`styles` sets defaults through the same structure as block supports. Prefer `theme.json` styles to CSS for anything the user should be able to change in **Styles**, because CSS in `style.css` cannot be overridden from the Site Editor.

- `styles.elements` targets HTML elements across all blocks: `link`, `heading`, `h1` to `h6`, `button`, `caption`, `cite`. Pseudo-classes `:hover`, `:focus`, `:focus-visible` and `:active` are supported on `link` and `button`.
- `styles.blocks["core/..."]` targets one block type. It can also contain `elements` for links or headings inside that block only.
- `styles.css` (and `css` inside a block) accepts custom CSS for cases the schema cannot express, but keep it small.

## CSS custom properties from presets

Every preset becomes a CSS custom property on `:root`, so your CSS, patterns and blocks can reference the design system instead of hard-coded values.

| Preset | Custom property | Utility class |
| --- | --- | --- |
| Color `primary` | `--wp--preset--color--primary` | `.has-primary-color`, `.has-primary-background-color` |
| Font size `large` | `--wp--preset--font-size--large` | `.has-large-font-size` |
| Font family `body` | `--wp--preset--font-family--body` | `.has-body-font-family` |
| Spacing `40` | `--wp--preset--spacing--40` | (used through `var()` in block styles) |
| `settings.custom.radius.small` | `--wp--custom--radius--small` | none |

```css
.acme-event-card {
	padding: var(--wp--preset--spacing--40);
	border-radius: var(--wp--custom--radius--small, 6px);
	background: var(--wp--preset--color--muted);
	color: var(--wp--preset--color--contrast);
	font-size: var(--wp--preset--font-size--small);
}
```

In PHP, read the merged values with `wp_get_global_settings()` and `wp_get_global_styles()`:

```php
<?php
$acme_palette = wp_get_global_settings( array( 'color', 'palette', 'theme' ) );
$acme_content = wp_get_global_settings( array( 'layout', 'contentSize' ) );
```

## Minimal block theme structure

```text
acme-theme/
├── style.css              Theme header (required) and a little CSS.
├── theme.json             Design system and settings.
├── functions.php          Optional: enqueue extra CSS, register block styles and pattern categories.
├── screenshot.png         1200 x 900.
├── templates/
│   ├── index.html         Required fallback template.
│   ├── single.html
│   ├── page.html
│   ├── archive.html
│   └── 404.html
├── parts/
│   ├── header.html
│   └── footer.html
├── patterns/              PHP files registered automatically from their header comment.
├── styles/                Style variations (JSON).
└── assets/fonts/
```

`style.css` header:

```css
/*
Theme Name: Acme Theme
Theme URI: https://example.com/acme-theme
Author: Acme Agency
Description: A block theme for event websites.
Requires at least: 6.6
Tested up to: 7.2
Requires PHP: 7.4
Version: 1.0.0
License: GPL-2.0-or-later
License URI: https://www.gnu.org/licenses/gpl-2.0.html
Text Domain: acme-theme
*/
```

`functions.php` in a block theme stays short:

```php
<?php
defined( 'ABSPATH' ) || exit;

add_action( 'wp_enqueue_scripts', 'acme_theme_styles' );

function acme_theme_styles(): void {
	wp_enqueue_style(
		'acme-theme',
		get_stylesheet_uri(),
		array(),
		wp_get_theme()->get( 'Version' )
	);
}

add_action( 'init', 'acme_theme_pattern_categories' );

function acme_theme_pattern_categories(): void {
	register_block_pattern_category( 'acme-events', array( 'label' => __( 'Events', 'acme-theme' ) ) );
}
```

## Templates and template parts

Templates are HTML files with block markup. Build them in the Site Editor, then copy the markup into the theme with **Export** or with the [Create Block Theme](https://wordpress.org/plugins/create-block-theme/) plugin, rather than writing block comments by hand.

```html
<!-- templates/single.html -->
<!-- wp:template-part {"slug":"header","area":"header","tagName":"header"} /-->

<!-- wp:group {"tagName":"main","layout":{"type":"constrained"}} -->
<main class="wp-block-group">
	<!-- wp:post-title {"level":1} /-->
	<!-- wp:post-featured-image {"aspectRatio":"16/9"} /-->
	<!-- wp:post-content {"layout":{"type":"constrained"}} /-->
	<!-- wp:post-terms {"term":"category"} /-->
	<!-- wp:comments -->
	<div class="wp-block-comments"><!-- wp:comments-title /--><!-- wp:comment-template --><!-- wp:comment-content /--><!-- /wp:comment-template --><!-- wp:post-comments-form /--></div>
	<!-- /wp:comments -->
</main>
<!-- /wp:group -->

<!-- wp:template-part {"slug":"footer","area":"footer","tagName":"footer"} /-->
```

Patterns in `patterns/` can contain PHP, which lets you translate strings and reference theme files in templates through `<!-- wp:pattern {"slug":"acme-theme/hero"} /-->`:

```php
<?php
/**
 * Title: Hero
 * Slug: acme-theme/hero
 * Categories: featured, acme-events
 * Inserter: yes
 */
?>
<!-- wp:cover {"url":"<?php echo esc_url( get_theme_file_uri( 'assets/images/hero.webp' ) ); ?>","dimRatio":50} -->
<div class="wp-block-cover">
	<span aria-hidden="true" class="wp-block-cover__background has-background-dim"></span>
	<img class="wp-block-cover__image-background" alt="" src="<?php echo esc_url( get_theme_file_uri( 'assets/images/hero.webp' ) ); ?>" data-object-fit="cover"/>
	<div class="wp-block-cover__inner-container">
		<!-- wp:heading {"level":1} -->
		<h1 class="wp-block-heading"><?php echo esc_html__( 'Meetups for developers in Karachi', 'acme-theme' ); ?></h1>
		<!-- /wp:heading -->
	</div>
</div>
<!-- /wp:cover -->
```

Once a user edits a template in the Site Editor, the edited copy is stored in the database and the theme file is ignored for that template. Use **Reset** in the Site Editor (or `wp post delete` on the `wp_template` post) to go back to the theme file after you ship an update.

## Style variations and section styles

A JSON file in `styles/` is a **style variation**: a complete alternative look that users pick under **Styles > Browse styles**. It has the same shape as `theme.json` and only needs the values that change.

```json
{
  "$schema": "https://schemas.wp.org/wp/6.6/theme.json",
  "version": 3,
  "title": "Night",
  "settings": {
    "color": {
      "palette": [
        { "slug": "base", "name": "Base", "color": "#0b1120" },
        { "slug": "contrast", "name": "Contrast", "color": "#e5e7eb" },
        { "slug": "primary", "name": "Primary", "color": "#34d399" },
        { "slug": "accent", "name": "Accent", "color": "#fbbf24" },
        { "slug": "muted", "name": "Muted", "color": "#1f2937" }
      ]
    }
  }
}
```

Since WordPress 6.6 a file in `styles/` can also be a **section style** (a block style variation) by listing `blockTypes`. It appears as a style option on those blocks and can restyle everything inside them, which is ideal for "dark section" or "highlight box" designs:

```json
{
  "$schema": "https://schemas.wp.org/wp/6.6/theme.json",
  "version": 3,
  "title": "Dark section",
  "slug": "section-dark",
  "blockTypes": [ "core/group", "core/columns", "core/cover" ],
  "styles": {
    "color": {
      "background": "var(--wp--preset--color--contrast)",
      "text": "var(--wp--preset--color--base)"
    },
    "elements": {
      "link": { "color": { "text": "var(--wp--preset--color--accent)" } }
    }
  }
}
```

Keep palettes in variations using the **same slugs** (`base`, `contrast`, `primary`) with different colors. Content that uses `has-primary-background-color` then follows the variation automatically.

## theme.json in classic and child themes

- **Classic themes** can add a `theme.json` to control the editor's palette, font sizes and spacing without becoming block themes. Templates stay in PHP. Start with `settings` only, then move editor styles into `styles` gradually.
- **Child themes** can have their own `theme.json`. It is merged on top of the parent's, so it only needs the values that differ, for example a different palette.
- Filters let plugins adjust the data at each layer: `wp_theme_json_data_default`, `wp_theme_json_data_blocks`, `wp_theme_json_data_theme` and `wp_theme_json_data_user`.

```php
<?php
// A plugin adds a "Brand" color to whatever theme is active.
add_filter( 'wp_theme_json_data_theme', 'acme_add_brand_color' );

function acme_add_brand_color( WP_Theme_JSON_Data $theme_json ): WP_Theme_JSON_Data {
	$data    = $theme_json->get_data();
	$palette = $data['settings']['color']['palette']['theme'] ?? array();

	$palette[] = array(
		'slug'  => 'acme-brand',
		'name'  => __( 'Brand', 'acme-events' ),
		'color' => '#01411c',
	);

	return $theme_json->update_with(
		array(
			'version'  => 3,
			'settings' => array( 'color' => array( 'palette' => $palette ) ),
		)
	);
}
```

## Checklist

- [ ] `theme.json` uses `"version": 3` and the matching `$schema` URL.
- [ ] The palette, font sizes and spacing scale are short, named by role (`primary`, `contrast`) and documented.
- [ ] Core default presets are disabled when they do not fit the design.
- [ ] Fonts are self-hosted through `fontFace`, with `font-display: swap`.
- [ ] Styles the user should be able to change live in `theme.json`, not `style.css`.
- [ ] CSS uses `var(--wp--preset--...)` custom properties instead of hard-coded values.
- [ ] Style variations reuse the same color slugs.
- [ ] The theme header declares `Requires at least`, `Tested up to` and `Requires PHP`.
