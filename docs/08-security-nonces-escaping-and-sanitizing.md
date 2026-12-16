# Security: Nonces, Escaping and Sanitizing

Most WordPress vulnerabilities reported in plugins and themes come from the same handful of mistakes: missing capability checks, missing nonces, unescaped output, unsanitized input and SQL built from strings. The rule that prevents nearly all of them is short: check permissions, verify intent, sanitize on input, escape on output and prepare every query. This chapter shows each step with the functions WordPress provides.

[Back to the handbook](../README.md#chapters) | Previous: [theme.json and Block Themes](07-theme-json-and-block-themes.md) | Next: [Performance](09-performance.md)

## Contents

- [The five rules](#the-five-rules)
- [Capabilities: who may do this](#capabilities-who-may-do-this)
- [Nonces protect intent](#nonces-protect-intent)
- [Sanitizing and validating input](#sanitizing-and-validating-input)
- [Escaping output](#escaping-output)
- [Safe SQL with wpdb prepare](#safe-sql-with-wpdb-prepare)
- [AJAX and admin-post handlers](#ajax-and-admin-post-handlers)
- [File uploads and file paths](#file-uploads-and-file-paths)
- [Redirects, remote requests and secrets](#redirects-remote-requests-and-secrets)
- [Checklist](#checklist)

## The five rules

| Step | Question | WordPress tools |
| --- | --- | --- |
| 1. Capability | Is this user allowed to do this to this object? | `current_user_can()` |
| 2. Nonce | Did the user mean to do it, from our form? | `wp_nonce_field()`, `check_admin_referer()`, `check_ajax_referer()`, `wp_verify_nonce()` |
| 3. Sanitize / validate | Is the input the shape we expect? | `sanitize_*()`, `absint()`, `wp_unslash()`, allow lists |
| 4. Escape | Is the output safe for where it is printed? | `esc_html()`, `esc_attr()`, `esc_url()`, `wp_kses()`, `wp_json_encode()` |
| 5. Prepare | Is user data kept out of the SQL structure? | `$wpdb->prepare()`, `$wpdb->insert()`, `WP_Query` |

Apply all five to every request handler: form submissions, AJAX, REST routes, shortcodes with attributes and admin pages with query arguments.

## Capabilities: who may do this

Check capabilities, never roles. Sites add custom roles and change role capabilities, and multisite super admins have capabilities without a matching role.

```php
<?php
// Bad: role check, and no object check.
if ( in_array( 'editor', wp_get_current_user()->roles, true ) ) {
	wp_delete_post( (int) $_GET['post'] );
}

// Good: meta capability on the specific object. WordPress maps it to the
// right primitive capability (delete_posts, delete_others_posts, ...).
$acme_post_id = isset( $_GET['post'] ) ? absint( $_GET['post'] ) : 0;
if ( $acme_post_id && current_user_can( 'delete_post', $acme_post_id ) ) {
	wp_trash_post( $acme_post_id );
}
```

`is_admin()` is **not** a permission check: it only says the request is for an admin screen (or `admin-ajax.php`, which any visitor can call). `is_user_logged_in()` is not a permission check either, because subscribers and customers are logged in.

## Nonces protect intent

A nonce ("number used once", although WordPress nonces are valid for 12 to 24 hours) proves that a request came from a form or link your site created for the current user and action. It stops cross-site request forgery (CSRF): a malicious page cannot make a logged-in admin's browser submit your form. A nonce is **not** authentication or authorization; always check capabilities as well.

```php
<?php
// 1. Add the nonce to the form. The action names exactly what will happen.
function acme_render_delete_form( int $event_id ): void {
	?>
	<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
		<input type="hidden" name="action" value="acme_delete_event">
		<input type="hidden" name="event_id" value="<?php echo esc_attr( $event_id ); ?>">
		<?php wp_nonce_field( 'acme_delete_event_' . $event_id, 'acme_nonce' ); ?>
		<?php submit_button( __( 'Delete event', 'acme-events' ), 'delete' ); ?>
	</form>
	<?php
}

// 2. Verify it before doing anything.
add_action( 'admin_post_acme_delete_event', 'acme_handle_delete_event' );

function acme_handle_delete_event(): void {
	$event_id = isset( $_POST['event_id'] ) ? absint( $_POST['event_id'] ) : 0;

	check_admin_referer( 'acme_delete_event_' . $event_id, 'acme_nonce' ); // Dies on failure.

	if ( ! current_user_can( 'delete_post', $event_id ) ) {
		wp_die( esc_html__( 'You are not allowed to delete this event.', 'acme-events' ), 403 );
	}

	wp_trash_post( $event_id );
	wp_safe_redirect( admin_url( 'edit.php?post_type=acme_event&trashed=1' ) );
	exit;
}
```

For links, use `wp_nonce_url()`:

```php
<?php
$acme_url = wp_nonce_url(
	add_query_arg(
		array(
			'action'   => 'acme_duplicate',
			'event_id' => 42,
		),
		admin_url( 'admin-post.php' )
	),
	'acme_duplicate_42'
);
// The handler calls check_admin_referer( 'acme_duplicate_42' ) with the default _wpnonce field.
```

Make the nonce action specific (include the object ID) so a nonce for "delete event 42" cannot be replayed to delete event 43. The REST API uses its own `wp_rest` nonce, covered in the [REST API chapter](05-rest-api.md#authentication).

## Sanitizing and validating input

Validate when you can reject bad input with an error (an email field must be an email). Sanitize when you can clean it into a safe shape. Do both early, right where the input enters your code, and work with the clean variable from then on.

WordPress adds slashes to `$_GET`, `$_POST`, `$_COOKIE` and `$_REQUEST` for historical reasons, so call `wp_unslash()` before sanitizing.

| Input | Function |
| --- | --- |
| Single-line text | `sanitize_text_field()` |
| Multi-line text | `sanitize_textarea_field()` |
| Email | `sanitize_email()` then `is_email()` to validate |
| Positive integer / ID | `absint()` |
| Integer that may be negative | `intval()` or `(int)` |
| Slug, key | `sanitize_key()` (lowercase, `a-z0-9_-`), `sanitize_title()` |
| URL to store | `esc_url_raw()` or `sanitize_url()` |
| File name | `sanitize_file_name()` |
| HTML class | `sanitize_html_class()` |
| Hex color | `sanitize_hex_color()` |
| Limited HTML (post content, bios) | `wp_kses_post()` or `wp_kses( $html, $allowed )` |
| One of a fixed set | `in_array( $value, $allowed, true )` |

```php
<?php
function acme_sanitize_registration( array $raw ): array {
	$raw = wp_unslash( $raw );

	$email = sanitize_email( $raw['email'] ?? '' );
	if ( ! is_email( $email ) ) {
		throw new InvalidArgumentException( 'Invalid email address.' );
	}

	$tickets = array( 'standard', 'student', 'vip' );
	$ticket  = sanitize_key( $raw['ticket'] ?? '' );

	return array(
		'name'    => sanitize_text_field( $raw['name'] ?? '' ),
		'email'   => $email,
		'phone'   => preg_replace( '/\D+/', '', (string) ( $raw['phone'] ?? '' ) ),
		'city'    => sanitize_text_field( $raw['city'] ?? '' ),
		'ticket'  => in_array( $ticket, $tickets, true ) ? $ticket : 'standard',
		'seats'   => max( 1, min( 5, absint( $raw['seats'] ?? 1 ) ) ),
		'message' => sanitize_textarea_field( $raw['message'] ?? '' ),
	);
}

// Only read the keys you expect. Never pass $_POST straight to a function.
// phpcs:ignore WordPress.Security.NonceVerification.Missing -- verified by the caller.
$acme_data = acme_sanitize_registration( $_POST );
```

Sanitizing input does not replace escaping output: data can reach your output from many places (the database, other plugins, imports) that never went through your sanitizer.

## Escaping output

Escape **late**: at the moment of output, with the function that matches the context. Escaping early and storing the result leads to double-escaping and gives a false sense of safety.

| Context | Function |
| --- | --- |
| Text between tags | `esc_html()` |
| HTML attribute value | `esc_attr()` |
| `href`, `src`, `action` | `esc_url()` |
| Text inside a `<textarea>` | `esc_textarea()` |
| Allowed HTML (post content) | `wp_kses_post()` |
| Inline JavaScript data | `wp_json_encode()` or `wp_add_inline_script()` / `wp_localize_script()` |
| Translated text | `esc_html__()`, `esc_html_e()`, `esc_attr__()`, `esc_attr_e()` |

```php
<?php
$acme_title = get_the_title();
$acme_url   = get_post_meta( get_the_ID(), 'acme_event_url', true );
$acme_bio   = get_user_meta( get_current_user_id(), 'description', true );
$acme_class = get_post_meta( get_the_ID(), 'acme_badge_class', true );
?>
<article class="acme-card <?php echo esc_attr( sanitize_html_class( $acme_class ) ); ?>">
	<h2><?php echo esc_html( $acme_title ); ?></h2>

	<a href="<?php echo esc_url( $acme_url ); ?>"><?php esc_html_e( 'Get tickets', 'acme-events' ); ?></a>

	<div class="acme-card__bio"><?php echo wp_kses_post( wpautop( $acme_bio ) ); ?></div>

	<input type="text" value="<?php echo esc_attr( $acme_title ); ?>" aria-label="<?php esc_attr_e( 'Event title', 'acme-events' ); ?>">

	<?php
	// Translations with placeholders: escape the whole result.
	printf(
		/* translators: %s: city name. */
		esc_html__( 'Happening in %s', 'acme-events' ),
		esc_html( get_post_meta( get_the_ID(), 'acme_city_name', true ) )
	);
	?>
</article>
<script>
	window.acmeEvent = <?php echo wp_json_encode( array( 'id' => get_the_ID(), 'title' => $acme_title ) ); ?>;
</script>
```

Allow a specific set of tags with `wp_kses()`:

```php
<?php
$acme_allowed = array(
	'a'      => array(
		'href'   => true,
		'target' => true,
		'rel'    => true,
	),
	'strong' => array(),
	'em'     => array(),
	'br'     => array(),
);
echo wp_kses( $acme_notice_html, $acme_allowed );
```

Functions that start with `the_` (like `the_title()`) and `get_the_*` filtered output are generally safe for their context, but anything you read from meta, options, user input or a remote API is not.

## Safe SQL with wpdb prepare

Use `WP_Query`, `get_posts()` and the meta, option and term APIs first. When you need raw SQL, never put variables into the query string; use `$wpdb->prepare()` placeholders: `%d` (integer), `%f` (float), `%s` (string) and `%i` (identifier such as a table or column name, WordPress 6.2+).

```php
<?php
global $wpdb;

$acme_city   = sanitize_text_field( wp_unslash( $_GET['city'] ?? '' ) );
$acme_status = 'publish';

// Bad: SQL injection.
// $wpdb->get_results( "SELECT * FROM {$wpdb->posts} WHERE post_title LIKE '%$acme_city%'" );

// Good: placeholders, and esc_like() for LIKE wildcards in user input.
$acme_rows = $wpdb->get_results(
	$wpdb->prepare(
		"SELECT ID, post_title FROM {$wpdb->posts} WHERE post_type = %s AND post_status = %s AND post_title LIKE %s LIMIT %d",
		'acme_event',
		$acme_status,
		'%' . $wpdb->esc_like( $acme_city ) . '%',
		20
	)
);

// Identifiers with %i (WordPress 6.2+).
$acme_table = $wpdb->prefix . 'acme_events_log';
$acme_count = (int) $wpdb->get_var( $wpdb->prepare( 'SELECT COUNT(*) FROM %i WHERE event_id = %d', $acme_table, 42 ) );

// IN () lists: one placeholder per value.
$acme_ids          = array( 3, 7, 11 );
$acme_placeholders = implode( ', ', array_fill( 0, count( $acme_ids ), '%d' ) );
$acme_titles       = $wpdb->get_col(
	$wpdb->prepare( "SELECT post_title FROM {$wpdb->posts} WHERE ID IN ($acme_placeholders)", ...$acme_ids )
);

// insert(), update() and delete() prepare values for you.
$wpdb->insert(
	$acme_table,
	array(
		'event_id'   => 42,
		'message'    => 'Registration opened',
		'created_at' => current_time( 'mysql', true ),
	),
	array( '%d', '%s', '%s' )
);
```

## AJAX and admin-post handlers

`admin-ajax.php` and `admin-post.php` are reachable by anyone. The `wp_ajax_nopriv_` and `admin_post_nopriv_` hooks run for logged-out visitors, and the plain hooks run for every logged-in user, including subscribers. Check the nonce and the capability in each handler.

```php
<?php
add_action( 'wp_ajax_acme_toggle_featured', 'acme_ajax_toggle_featured' );

function acme_ajax_toggle_featured(): void {
	check_ajax_referer( 'acme_toggle_featured', 'nonce' ); // Sends -1 and dies on failure.

	$event_id = isset( $_POST['event_id'] ) ? absint( $_POST['event_id'] ) : 0;
	if ( ! $event_id || ! current_user_can( 'edit_post', $event_id ) ) {
		wp_send_json_error( array( 'message' => __( 'Not allowed.', 'acme-events' ) ), 403 );
	}

	$featured = ! get_post_meta( $event_id, 'acme_featured', true );
	update_post_meta( $event_id, 'acme_featured', $featured ? 1 : 0 );

	wp_send_json_success( array( 'featured' => $featured ) );
}

// Pass the nonce to the script that calls the endpoint.
add_action( 'admin_enqueue_scripts', 'acme_ajax_script' );

function acme_ajax_script(): void {
	wp_enqueue_script( 'acme-admin', plugins_url( 'build/admin.js', __FILE__ ), array(), '1.0.0', array( 'in_footer' => true ) );
	wp_add_inline_script(
		'acme-admin',
		'window.acmeAdmin = ' . wp_json_encode(
			array(
				'ajaxUrl' => admin_url( 'admin-ajax.php' ),
				'nonce'   => wp_create_nonce( 'acme_toggle_featured' ),
			)
		) . ';',
		'before'
	);
}
```

For new features, prefer a REST route: arguments, permissions and responses are structured and easier to review.

## File uploads and file paths

```php
<?php
function acme_handle_upload(): int {
	if ( ! current_user_can( 'upload_files' ) ) {
		return 0;
	}
	check_admin_referer( 'acme_upload', 'acme_upload_nonce' );

	require_once ABSPATH . 'wp-admin/includes/file.php';
	require_once ABSPATH . 'wp-admin/includes/media.php';
	require_once ABSPATH . 'wp-admin/includes/image.php';

	// Allow only the types you need. WordPress checks the real file type, not only the extension.
	add_filter( 'upload_mimes', 'acme_only_pdf_and_images' );
	$attachment_id = media_handle_upload( 'acme_file', 0 );
	remove_filter( 'upload_mimes', 'acme_only_pdf_and_images' );

	return is_wp_error( $attachment_id ) ? 0 : $attachment_id;
}

function acme_only_pdf_and_images(): array {
	return array(
		'pdf'          => 'application/pdf',
		'jpg|jpeg|jpe' => 'image/jpeg',
		'png'          => 'image/png',
		'webp'         => 'image/webp',
	);
}

// Never build include paths from user input.
$acme_view    = sanitize_key( $_GET['view'] ?? 'list' );
$acme_allowed = array( 'list', 'grid', 'calendar' );
if ( in_array( $acme_view, $acme_allowed, true ) ) {
	include __DIR__ . '/templates/events-' . $acme_view . '.php';
}
```

Never allow SVG uploads without a sanitizer: SVG files can contain JavaScript.

## Redirects, remote requests and secrets

```php
<?php
// Redirect only to allowed hosts. wp_validate_redirect() swaps an unknown host for the
// fallback you choose; wp_safe_redirect() checks again and would fall back to wp-admin.
$acme_to = isset( $_GET['redirect_to'] ) ? esc_url_raw( wp_unslash( $_GET['redirect_to'] ) ) : home_url( '/' );
wp_safe_redirect( wp_validate_redirect( $acme_to, home_url( '/' ) ) );
exit;
```

```php
<?php
// Remote requests: use the HTTP API, keep TLS verification on and set a timeout.
$acme_response = wp_safe_remote_get(
	'https://api.example.com/v1/rates?base=PKR',
	array(
		'timeout' => 5,
		'headers' => array( 'Authorization' => 'Bearer ' . ACME_EVENTS_API_KEY ),
	)
);

if ( is_wp_error( $acme_response ) || 200 !== wp_remote_retrieve_response_code( $acme_response ) ) {
	return;
}
$acme_rates = json_decode( wp_remote_retrieve_body( $acme_response ), true );
```

- `wp_safe_remote_get()` and `wp_safe_remote_post()` refuse local and private network addresses, which prevents server-side request forgery when the URL comes from a user.
- Keep API keys in `wp-config.php` constants or environment variables, not in options that every admin and every backup can read, and never in JavaScript.
- Do not disable `sslverify`.
- Hide nothing sensitive in HTML comments, and never print `var_dump()` or SQL errors on production.

## Checklist

- [ ] Every handler checks `current_user_can()` with a meta capability on the specific object.
- [ ] Every form, state-changing link and AJAX call has a specific nonce that is verified before any work.
- [ ] Input is unslashed, then sanitized or validated with an allow list at the point it enters.
- [ ] Output is escaped late with the function for its context, including translated strings.
- [ ] Raw SQL uses `$wpdb->prepare()` with `%d`, `%s`, `%f` and `%i`; `LIKE` values use `esc_like()`.
- [ ] Uploads are limited by capability and MIME type; file paths are never built from raw input.
- [ ] Redirects use `wp_safe_redirect()`; remote calls use `wp_safe_remote_*()` with a timeout.
- [ ] Secrets live in `wp-config.php` or the environment.
- [ ] PHPCS with the WordPress Coding Standards runs on every change.
