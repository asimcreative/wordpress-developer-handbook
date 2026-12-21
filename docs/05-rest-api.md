# REST API

The WordPress REST API powers the block editor, headless front ends, mobile apps and integrations. You will use it in two ways: consuming the built-in endpoints for posts, terms and users, and registering your own routes for plugin features. This chapter covers both, with the parts people most often get wrong: permission callbacks, argument validation, response shape, authentication and calling the API from JavaScript.

[Back to the handbook](../README.md#chapters) | Previous: [Metadata, Options and Settings](04-metadata-options-and-settings.md) | Next: [Block Development with block.json](06-block-development-with-block-json.md)

## Contents

- [Built-in endpoints](#built-in-endpoints)
- [Registering a custom route](#registering-a-custom-route)
- [Arguments, validation and sanitizing](#arguments-validation-and-sanitizing)
- [Permission callbacks](#permission-callbacks)
- [A controller class](#a-controller-class)
- [Adding fields to existing endpoints](#adding-fields-to-existing-endpoints)
- [Authentication](#authentication)
- [Calling the API from JavaScript](#calling-the-api-from-javascript)
- [Errors and status codes](#errors-and-status-codes)
- [Checklist](#checklist)

## Built-in endpoints

Every post type and taxonomy registered with `show_in_rest => true` gets endpoints under `/wp-json/wp/v2/`.

```bash
# Discover routes.
curl https://example.com/wp-json/

# Latest 5 events, only some fields, with embedded featured image and terms.
curl "https://example.com/wp-json/wp/v2/acme_event?per_page=5&_fields=id,title,link,meta&_embed=wp:featuredmedia,wp:term"

# Search across post types.
curl "https://example.com/wp-json/wp/v2/search?search=laravel&type=post"

# Pagination totals are in headers.
curl -I "https://example.com/wp-json/wp/v2/posts?per_page=10&page=2"
# X-WP-Total: 87
# X-WP-TotalPages: 9
```

`_fields` keeps responses small and fast; use it in every request where you do not need the full object. `per_page` is capped at 100.

If the site uses plain permalinks, the API lives at `/?rest_route=/wp/v2/posts`. Use `rest_url()` in PHP and `wpApiSettings.root` or `apiFetch` in JavaScript so your code works in both cases.

## Registering a custom route

Register routes on `rest_api_init`. A route is a namespace (`acme-events/v1`) plus a path, with one or more endpoints (HTTP methods).

```php
<?php
add_action( 'rest_api_init', 'acme_events_register_routes' );

function acme_events_register_routes(): void {
	register_rest_route(
		'acme-events/v1',
		'/events/upcoming',
		array(
			'methods'             => WP_REST_Server::READABLE, // GET.
			'callback'            => 'acme_events_rest_upcoming',
			'permission_callback' => '__return_true', // Public data: say so explicitly.
			'args'                => array(
				'city'  => array(
					'type'              => 'string',
					'description'       => __( 'City slug, for example karachi.', 'acme-events' ),
					'validate_callback' => 'rest_validate_request_arg', // Needed next to a sanitize_callback, see below.
					'sanitize_callback' => 'sanitize_title',
				),
				'limit' => array(
					'type'    => 'integer',
					'default' => 5,
					'minimum' => 1,
					'maximum' => 20,
				),
			),
		)
	);
}

function acme_events_rest_upcoming( WP_REST_Request $request ): WP_REST_Response {
	$args = array(
		'post_type'      => 'acme_event',
		'posts_per_page' => $request['limit'],
		'no_found_rows'  => true,
		'meta_key'       => 'acme_event_date',
		'orderby'        => 'meta_value',
		'order'          => 'ASC',
	);

	if ( $request['city'] ) {
		$args['tax_query'] = array(
			array(
				'taxonomy' => 'acme_city',
				'field'    => 'slug',
				'terms'    => $request['city'],
			),
		);
	}

	$events = array_map(
		function ( WP_Post $post ): array {
			return array(
				'id'    => $post->ID,
				'title' => get_the_title( $post ),
				'date'  => get_post_meta( $post->ID, 'acme_event_date', true ),
				'link'  => get_permalink( $post ),
			);
		},
		get_posts( $args )
	);

	return new WP_REST_Response( $events, 200 );
}
```

The endpoint is now at `GET /wp-json/acme-events/v1/events/upcoming?city=karachi&limit=3`.

- Always version the namespace (`/v1`). When you change the response shape incompatibly, add `/v2` and keep `/v1` working.
- Use `WP_REST_Server::READABLE`, `CREATABLE`, `EDITABLE`, `DELETABLE` and `ALLMETHODS` instead of string methods.
- Return `WP_REST_Response` (or an array, which WordPress wraps) for success and `WP_Error` for failure.

## Arguments, validation and sanitizing

When an argument has a `type`, WordPress validates and sanitizes it against the JSON schema for you: `rest_validate_value_from_schema()` and `rest_sanitize_value_from_schema()` run automatically. Supported keywords include `type`, `enum`, `minimum`, `maximum`, `minLength`, `maxLength`, `pattern`, `format` (`email`, `uri`, `date-time`, `uuid`, `hex-color`, `ip`), `items` and `properties`.

```php
<?php
$acme_registration_args = array(
	'event_id' => array(
		'type'     => 'integer',
		'required' => true,
		'minimum'  => 1,
	),
	'name'     => array(
		'type'      => 'string',
		'required'  => true,
		'minLength' => 2,
		'maxLength' => 80,
	),
	'email'    => array(
		'type'     => 'string',
		'format'   => 'email',
		'required' => true,
	),
	'phone'    => array(
		'type'    => 'string',
		'pattern' => '^03[0-9]{2}[0-9]{7}$', // Pakistani mobile, e.g. 03000000000.
	),
	'ticket'   => array(
		'type'    => 'string',
		'enum'    => array( 'standard', 'student', 'vip' ),
		'default' => 'standard',
	),
	'seats'    => array(
		'type'              => 'integer',
		'default'           => 1,
		'validate_callback' => function ( $value, WP_REST_Request $request, string $param ) {
			$valid = rest_validate_request_arg( $value, $request, $param );
			if ( is_wp_error( $valid ) ) {
				return $valid;
			}
			$available = (int) get_post_meta( (int) $request['event_id'], 'acme_event_seats', true );
			if ( $value > $available ) {
				return new WP_Error( 'acme_no_seats', __( 'Not enough seats left.', 'acme-events' ) );
			}
			return true;
		},
	),
);
```

Adding your own callback changes what WordPress does for you:

| Argument has | Schema check |
| --- | --- |
| `type` only | Yes: validated and sanitized by `rest_parse_request_arg()`. |
| `type` and `validate_callback` | Yes, but after your callback. Your callback gets the raw value, which can still be the wrong type, so call `rest_validate_request_arg( $value, $request, $param )` first, as `seats` does above. |
| `type` and `sanitize_callback` | **No.** `minimum`, `enum` and even `type` are ignored. Add `'validate_callback' => 'rest_validate_request_arg'` to keep them. |

The last row is easy to miss. With `'type' => 'integer', 'maximum' => 20, 'sanitize_callback' => 'absint'`, a request with `99` passes. With `'type' => 'string', 'sanitize_callback' => 'sanitize_title'`, a request with `?city[]=a` passes an array to `sanitize_title()` and ends in a PHP fatal error instead of a `400` response.

An error from a validation callback always reaches the client as `400 rest_invalid_param`, whatever status you put in the `WP_Error`. To answer with another status, such as `409` for a full event, make that check in the main callback.

## Permission callbacks

`permission_callback` is required for every route. Leaving it out triggers a `_doing_it_wrong` notice, and returning `true` by accident exposes private data or write actions to anyone.

```php
<?php
register_rest_route(
	'acme-events/v1',
	'/events/(?P<id>\d+)/registrations',
	array(
		array(
			'methods'             => WP_REST_Server::READABLE,
			'callback'            => 'acme_events_list_registrations',
			// Only users who can edit this event may list its registrations.
			'permission_callback' => function ( WP_REST_Request $request ) {
				return current_user_can( 'edit_post', (int) $request['id'] );
			},
		),
		array(
			'methods'             => WP_REST_Server::CREATABLE,
			'callback'            => 'acme_events_create_registration',
			// Logged-in users may register themselves.
			'permission_callback' => 'is_user_logged_in',
			'args'                => array(
				'ticket' => array(
					'type' => 'string',
					'enum' => array( 'standard', 'student', 'vip' ),
				),
			),
		),
	)
);
```

Rules:

- Check capabilities (`current_user_can()`), not roles. Check object-level capabilities (`edit_post`, `$id`) when the route targets one object.
- Return `true`, `false` or a `WP_Error` with a status. Returning `false` sends a `401` for logged-out users and a `403` for logged-in users.
- Use `'__return_true'` for public endpoints so it is obvious in review that the route is public on purpose.
- The REST API does not need your own nonce checks: cookie authentication already requires the `wp_rest` nonce, and `current_user_can()` is `0` for requests without it.

## A controller class

For anything larger than one route, extend `WP_REST_Controller`. You get a standard structure, schema support and the `_fields` filtering for free.

```php
<?php
namespace Acme\Events\Rest;

use WP_Error;
use WP_REST_Controller;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

defined( 'ABSPATH' ) || exit;

final class EventsController extends WP_REST_Controller {
	public function __construct() {
		$this->namespace = 'acme-events/v1';
		$this->rest_base = 'events';
	}

	public function register_routes(): void {
		register_rest_route(
			$this->namespace,
			'/' . $this->rest_base . '/(?P<id>[\d]+)',
			array(
				array(
					'methods'             => WP_REST_Server::READABLE,
					'callback'            => array( $this, 'get_item' ),
					'permission_callback' => array( $this, 'get_item_permissions_check' ),
					'args'                => array(
						'context' => $this->get_context_param( array( 'default' => 'view' ) ),
					),
				),
				'schema' => array( $this, 'get_public_item_schema' ),
			)
		);
	}

	public function get_item_permissions_check( $request ) {
		$post = get_post( (int) $request['id'] );
		if ( ! $post || 'acme_event' !== $post->post_type ) {
			return new WP_Error( 'rest_not_found', __( 'Event not found.', 'acme-events' ), array( 'status' => 404 ) );
		}
		return 'publish' === $post->post_status || current_user_can( 'read_post', $post->ID );
	}

	public function get_item( $request ) {
		$post = get_post( (int) $request['id'] );
		$data = $this->prepare_item_for_response( $post, $request );
		return rest_ensure_response( $data );
	}

	public function prepare_item_for_response( $item, $request ) {
		$fields = $this->get_fields_for_response( $request );
		$data   = array();

		if ( in_array( 'id', $fields, true ) ) {
			$data['id'] = $item->ID;
		}
		if ( in_array( 'title', $fields, true ) ) {
			$data['title'] = get_the_title( $item );
		}
		if ( in_array( 'date', $fields, true ) ) {
			$data['date'] = get_post_meta( $item->ID, 'acme_event_date', true );
		}

		$data = $this->filter_response_by_context( $data, $request['context'] ?? 'view' );
		return new WP_REST_Response( $data );
	}

	public function get_item_schema(): array {
		if ( $this->schema ) {
			return $this->add_additional_fields_schema( $this->schema );
		}

		$this->schema = array(
			'$schema'    => 'http://json-schema.org/draft-04/schema#',
			'title'      => 'acme-event',
			'type'       => 'object',
			'properties' => array(
				'id'    => array(
					'type'     => 'integer',
					'context'  => array( 'view', 'edit' ),
					'readonly' => true,
				),
				'title' => array(
					'type'    => 'string',
					'context' => array( 'view', 'edit' ),
				),
				'date'  => array(
					'type'    => 'string',
					'format'  => 'date',
					'context' => array( 'view', 'edit' ),
				),
			),
		);

		return $this->add_additional_fields_schema( $this->schema );
	}
}
```

## Adding fields to existing endpoints

To add computed data to a core endpoint, use `register_rest_field()`. For stored meta, `register_post_meta()` with `show_in_rest` is simpler and already supports updates.

```php
<?php
add_action( 'rest_api_init', 'acme_events_register_fields' );

function acme_events_register_fields(): void {
	register_rest_field(
		'acme_event',
		'seats_left',
		array(
			'get_callback' => function ( array $post ): int {
				$total = (int) get_post_meta( $post['id'], 'acme_event_seats', true );
				$taken = (int) get_post_meta( $post['id'], 'acme_event_registrations', true );
				return max( 0, $total - $taken );
			},
			'schema'       => array(
				'type'        => 'integer',
				'description' => __( 'Seats still available.', 'acme-events' ),
				'context'     => array( 'view' ),
				'readonly'    => true,
			),
		)
	);
}
```

## Authentication

| Client | Method |
| --- | --- |
| JavaScript on the same site (admin, blocks, theme) | Cookie authentication with the `wp_rest` nonce. `apiFetch` sends it automatically in the admin; on the front end pass `wp_create_nonce( 'wp_rest' )` to your script. |
| Server-to-server, scripts, mobile apps | **Application Passwords** (Users > Profile). Sent as HTTP Basic auth over HTTPS. |
| Third-party apps acting for users | OAuth through a plugin. |

```bash
# Application Password (spaces in the password are optional).
curl -u "editor:abcd efgh ijkl mnop qrst uvwx" \
  -H "Content-Type: application/json" \
  -d '{"title":"Laravel Meetup Karachi","status":"draft"}' \
  https://example.com/wp-json/wp/v2/acme_event
```

Never put an Application Password or admin credentials in front-end JavaScript.

## Calling the API from JavaScript

Use `@wordpress/api-fetch` in blocks and admin screens. It adds the nonce, the root URL and JSON handling.

```js
import apiFetch from '@wordpress/api-fetch';
import { addQueryArgs } from '@wordpress/url';

export async function loadUpcomingEvents( city ) {
	return apiFetch( {
		path: addQueryArgs( '/acme-events/v1/events/upcoming', { city, limit: 3 } ),
	} );
}

export async function register( eventId, ticket ) {
	try {
		return await apiFetch( {
			path: `/acme-events/v1/events/${ eventId }/registrations`,
			method: 'POST',
			data: { ticket },
		} );
	} catch ( error ) {
		// error.code and error.message come from the WP_Error on the server.
		throw new Error( error.message );
	}
}
```

On the front end without a build step, enqueue the core `wp-api-fetch` script as a dependency and use `wp.apiFetch` the same way. It picks up the nonce that WordPress prints for it.

## Errors and status codes

```php
<?php
function acme_events_create_registration( WP_REST_Request $request ) {
	$event = get_post( (int) $request['id'] );
	if ( ! $event || 'acme_event' !== $event->post_type ) {
		return new WP_Error( 'acme_event_not_found', __( 'Event not found.', 'acme-events' ), array( 'status' => 404 ) );
	}

	$registration_id = wp_insert_post(
		array(
			'post_type'   => 'acme_registration',
			'post_status' => 'publish',
			'post_parent' => $event->ID,
			'post_author' => get_current_user_id(),
			'post_title'  => sprintf( 'Registration for %d', $event->ID ),
		),
		true
	);

	if ( is_wp_error( $registration_id ) ) {
		return new WP_Error( 'acme_registration_failed', __( 'Could not save the registration.', 'acme-events' ), array( 'status' => 500 ) );
	}

	$response = new WP_REST_Response( array( 'id' => $registration_id ), 201 );
	$response->header( 'Location', rest_url( 'acme-events/v1/registrations/' . $registration_id ) );
	return $response;
}
```

Use `400` for invalid input (WordPress returns it for failed argument validation), `401`/`403` for authentication and permission, `404` for missing objects, `409` for conflicts such as a full event, `201` for created resources. Do not leak internal error messages or SQL to the client.

## Checklist

- [ ] Every route has a versioned, prefixed namespace and an explicit `permission_callback`.
- [ ] Permission callbacks check capabilities on the specific object, not roles.
- [ ] Every argument has a `type` and constraints (`enum`, `minimum`, `maxLength`, `format`, `pattern`), plus `rest_validate_request_arg` when it also has a `sanitize_callback`.
- [ ] Responses return only the fields clients need; requests use `_fields`.
- [ ] Errors are `WP_Error` objects with the right HTTP status and no internal details.
- [ ] Front-end scripts use cookie auth with the `wp_rest` nonce; scripts and apps use Application Passwords over HTTPS.
- [ ] `per_page` is bounded and lists are paginated.
