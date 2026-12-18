# WooCommerce Hooks Basics

WooCommerce is built on the same hooks as WordPress, with hundreds of its own actions and filters for products, the cart, checkout, orders and emails. This chapter covers what a WooCommerce extension needs before its first hook: declaring compatibility with High-Performance Order Storage (HPOS) and the block checkout, using the CRUD objects instead of post meta, and the hooks you will use most, with examples for stores in Pakistan such as PKR prices and cash on delivery rules.

[Back to the handbook](../README.md#chapters) | Previous: [WP-CLI](10-wp-cli.md)

## Contents

- [Before your first hook](#before-your-first-hook)
- [HPOS and the CRUD objects](#hpos-and-the-crud-objects)
- [Product page hooks](#product-page-hooks)
- [Cart hooks: fees, validation and prices](#cart-hooks-fees-validation-and-prices)
- [Checkout fields: classic and block checkout](#checkout-fields-classic-and-block-checkout)
- [Payment gateways and cash on delivery](#payment-gateways-and-cash-on-delivery)
- [Order lifecycle hooks](#order-lifecycle-hooks)
- [Emails and template overrides](#emails-and-template-overrides)
- [Currency and PKR formatting](#currency-and-pkr-formatting)
- [Checklist](#checklist)

## Before your first hook

1. **Require WooCommerce.** Use the `Requires Plugins: woocommerce` header (WordPress 6.5+) so your extension cannot be activated without it, and add the WooCommerce version headers.
2. **Declare feature compatibility** on `before_woocommerce_init`. Without it, WooCommerce shows your plugin as incompatible with HPOS and the cart and checkout blocks, and store owners may be blocked from enabling them.
3. **Hook in after WooCommerce has loaded**: `plugins_loaded` (WooCommerce is loaded then) or `woocommerce_init`.

```php
<?php
/**
 * Plugin Name:          Acme Store Tweaks
 * Description:          Store rules for a Pakistani WooCommerce shop.
 * Version:              1.0.0
 * Requires at least:    6.6
 * Requires PHP:         7.4
 * Requires Plugins:     woocommerce
 * WC requires at least: 8.0
 * WC tested up to:      11.3
 * License:              GPL-2.0-or-later
 * Text Domain:          acme-store
 */

defined( 'ABSPATH' ) || exit;

add_action(
	'before_woocommerce_init',
	function () {
		if ( class_exists( \Automattic\WooCommerce\Utilities\FeaturesUtil::class ) ) {
			\Automattic\WooCommerce\Utilities\FeaturesUtil::declare_compatibility( 'custom_order_tables', __FILE__, true );
			\Automattic\WooCommerce\Utilities\FeaturesUtil::declare_compatibility( 'cart_checkout_blocks', __FILE__, true );
		}
	}
);

add_action( 'plugins_loaded', 'acme_store_boot' );

function acme_store_boot(): void {
	if ( ! class_exists( 'WooCommerce' ) ) {
		return; // Safety net for sites where the dependency header is not enforced.
	}
	require_once __DIR__ . '/includes/hooks.php';
}
```

Only declare `true` for a feature after you have tested with it. Declare `false` if you know your code breaks with it; that is better than no declaration.

## HPOS and the CRUD objects

High-Performance Order Storage keeps orders in dedicated tables (`wc_orders`, `wc_orders_meta` and others) instead of `wp_posts` and `wp_postmeta`. It is the default for new stores. Code that reads orders with `get_post_meta()`, `WP_Query` or SQL against `wp_posts` silently gets nothing on those stores.

```php
<?php
// Bad: assumes orders are posts.
$acme_phone = get_post_meta( $order_id, '_billing_phone', true );
update_post_meta( $order_id, '_acme_courier', 'TCS' );
$acme_orders = get_posts( array( 'post_type' => 'shop_order', 'post_status' => 'wc-processing' ) );

// Good: CRUD objects work with both storage engines.
$acme_order = wc_get_order( $order_id );
if ( $acme_order ) {
	$acme_phone = $acme_order->get_billing_phone();

	$acme_order->update_meta_data( '_acme_courier', 'TCS' );
	$acme_order->save(); // Nothing is written until save().
}

// Query orders with wc_get_orders().
$acme_orders = wc_get_orders(
	array(
		'status'         => array( 'wc-processing' ),
		'payment_method' => 'cod',
		'date_created'   => '>' . ( time() - WEEK_IN_SECONDS ),
		'limit'          => 50,
		'return'         => 'ids',
	)
);
```

The same rule applies to products: use `wc_get_product()`, `$product->get_price()`, `$product->update_meta_data()` and `$product->save()` instead of reading `_price` meta directly.

To add a column to the orders list screen, hook both list screens, because the screen differs between storage engines:

```php
<?php
add_filter( 'manage_woocommerce_page_wc-orders_columns', 'acme_add_courier_column' ); // HPOS.
add_filter( 'manage_edit-shop_order_columns', 'acme_add_courier_column' );            // Posts storage.

function acme_add_courier_column( array $columns ): array {
	$columns['acme_courier'] = __( 'Courier', 'acme-store' );
	return $columns;
}

add_action( 'manage_woocommerce_page_wc-orders_custom_column', 'acme_render_courier_column', 10, 2 );
add_action( 'manage_shop_order_posts_custom_column', 'acme_render_courier_column', 10, 2 );

function acme_render_courier_column( string $column, $order_or_id ): void {
	if ( 'acme_courier' !== $column ) {
		return;
	}
	$order = $order_or_id instanceof WC_Order ? $order_or_id : wc_get_order( $order_or_id );
	echo esc_html( $order ? $order->get_meta( '_acme_courier' ) : '' );
}
```

## Product page hooks

The classic single product template is built from actions with priorities, so you can insert content between existing parts or move them. In `woocommerce_single_product_summary`: title `5`, rating `10`, price `10`, excerpt `20`, add to cart `30`, meta `40`, sharing `50`.

```php
<?php
// Show a delivery note under the price.
add_action( 'woocommerce_single_product_summary', 'acme_delivery_note', 15 );

function acme_delivery_note(): void {
	echo '<p class="acme-delivery-note">' . esc_html__( 'Delivery in 2 to 4 working days across Pakistan. Cash on delivery available.', 'acme-store' ) . '</p>';
}

// Move the excerpt below the add to cart button.
remove_action( 'woocommerce_single_product_summary', 'woocommerce_template_single_excerpt', 20 );
add_action( 'woocommerce_single_product_summary', 'woocommerce_template_single_excerpt', 35 );

// Change the add to cart button text.
add_filter( 'woocommerce_product_single_add_to_cart_text', 'acme_add_to_cart_text', 10, 2 );

function acme_add_to_cart_text( string $text, WC_Product $product ): string {
	return $product->is_on_backorder() ? __( 'Pre-order', 'acme-store' ) : $text;
}

// Add a tab.
add_filter( 'woocommerce_product_tabs', 'acme_size_guide_tab' );

function acme_size_guide_tab( array $tabs ): array {
	$tabs['acme_size_guide'] = array(
		'title'    => __( 'Size guide', 'acme-store' ),
		'priority' => 25,
		'callback' => 'acme_render_size_guide',
	);
	return $tabs;
}

function acme_render_size_guide(): void {
	echo wp_kses_post( wpautop( get_post_meta( get_the_ID(), '_acme_size_guide', true ) ) );
}
```

Block themes render the product page with WooCommerce blocks. Most classic `woocommerce_single_product_summary` hooks are still fired by the compatibility layer when the template uses the classic product blocks, but test every hook in the theme you ship for. For new block-theme features, filtering block output with `render_block_{$block_name}` is often more reliable.

## Cart hooks: fees, validation and prices

```php
<?php
// Add a cash on delivery handling fee. Runs on every cart calculation.
add_action( 'woocommerce_cart_calculate_fees', 'acme_cod_fee' );

function acme_cod_fee( WC_Cart $cart ): void {
	if ( is_admin() && ! wp_doing_ajax() ) {
		return;
	}
	$method = WC()->session ? WC()->session->get( 'chosen_payment_method' ) : '';
	if ( 'cod' === $method ) {
		$cart->add_fee( __( 'COD handling', 'acme-store' ), 100, false );
	}
}

// Limit how many of one product a customer can add.
add_filter( 'woocommerce_add_to_cart_validation', 'acme_limit_quantity', 10, 3 );

function acme_limit_quantity( bool $passed, int $product_id, int $quantity ): bool {
	$in_cart = 0;
	foreach ( WC()->cart->get_cart() as $item ) {
		if ( (int) $item['product_id'] === $product_id ) {
			$in_cart += (int) $item['quantity'];
		}
	}

	if ( $in_cart + $quantity > 5 ) {
		wc_add_notice( __( 'You can order up to 5 of this item.', 'acme-store' ), 'error' );
		return false;
	}
	return $passed;
}

// Change prices in the cart (for example a member discount).
add_action( 'woocommerce_before_calculate_totals', 'acme_member_prices', 20 );

function acme_member_prices( WC_Cart $cart ): void {
	if ( ! is_user_logged_in() || did_action( 'woocommerce_before_calculate_totals' ) > 1 ) {
		return;
	}
	foreach ( $cart->get_cart() as $item ) {
		$price = (float) $item['data']->get_price();
		$item['data']->set_price( round( $price * 0.9 ) );
	}
}
```

The cart and checkout blocks call the Store API instead of `admin-ajax.php`, but the Store API uses the same `WC_Cart`, so fees and price changes from these hooks apply to both. Fees that depend on the chosen payment method are the exception to test carefully: the classic checkout refreshes totals when the customer switches method, while the block checkout may not recalculate until something else in the cart changes. If the fee must always be right, charge it through a shipping method or show it as a note instead.

## Checkout fields: classic and block checkout

The cart and checkout blocks are the default for new stores (WooCommerce 8.3+). Hooks such as `woocommerce_checkout_fields`, `woocommerce_after_order_notes` and `woocommerce_checkout_process` only affect the **classic** shortcode checkout. For the block checkout, use the Additional Checkout Fields API (WooCommerce 8.9+).

```php
<?php
// Block checkout: a required "Nearest landmark" field in the address form.
add_action( 'woocommerce_init', 'acme_register_checkout_fields' );

function acme_register_checkout_fields(): void {
	if ( ! function_exists( 'woocommerce_register_additional_checkout_field' ) ) {
		return;
	}

	woocommerce_register_additional_checkout_field(
		array(
			'id'       => 'acme/landmark',
			'label'    => __( 'Nearest landmark', 'acme-store' ),
			'location' => 'address',
			'type'     => 'text',
			'required' => true,
		)
	);

	woocommerce_register_additional_checkout_field(
		array(
			'id'       => 'acme/delivery-time',
			'label'    => __( 'Preferred delivery time', 'acme-store' ),
			'location' => 'order', // Called 'additional' in older WooCommerce versions.
			'type'     => 'select',
			'options'  => array(
				array(
					'value' => 'morning',
					'label' => __( 'Morning', 'acme-store' ),
				),
				array(
					'value' => 'evening',
					'label' => __( 'Evening', 'acme-store' ),
				),
			),
		)
	);
}
```

Fields registered this way are validated, saved with the order and shown in the admin order screen and emails without extra code.

The same idea for the classic checkout:

```php
<?php
add_filter( 'woocommerce_checkout_fields', 'acme_classic_checkout_fields' );

function acme_classic_checkout_fields( array $fields ): array {
	$fields['billing']['billing_phone']['placeholder'] = '03XX XXXXXXX';
	$fields['billing']['billing_phone']['required']    = true;

	unset( $fields['billing']['billing_company'], $fields['billing']['billing_postcode'] );

	$fields['billing']['billing_landmark'] = array(
		'label'    => __( 'Nearest landmark', 'acme-store' ),
		'required' => true,
		'class'    => array( 'form-row-wide' ),
		'priority' => 55,
	);

	$fields['order']['acme_gift_message'] = array(
		'type'     => 'textarea',
		'label'    => __( 'Gift message', 'acme-store' ),
		'required' => false,
	);
	return $fields;
}

add_action( 'woocommerce_checkout_create_order', 'acme_save_gift_message', 10, 2 );

function acme_save_gift_message( WC_Order $order, array $data ): void {
	if ( ! empty( $data['acme_gift_message'] ) ) {
		$order->update_meta_data( '_acme_gift_message', sanitize_textarea_field( $data['acme_gift_message'] ) );
	}
}
```

Fields whose key starts with `billing_` or `shipping_` need no save code: the classic checkout stores them as order meta with a leading underscore (`_billing_landmark`) and on the customer's profile (`billing_landmark`). Any other field, such as `acme_gift_message` above, is validated and passed to `woocommerce_checkout_create_order` but not stored unless you save it. That hook receives the order before it is saved, so you only call `update_meta_data()`; WooCommerce saves it.

## Payment gateways and cash on delivery

```php
<?php
// Hide cash on delivery above PKR 50,000 or for digital-only carts.
add_filter( 'woocommerce_available_payment_gateways', 'acme_cod_rules' );

function acme_cod_rules( array $gateways ): array {
	if ( is_admin() || ! isset( $gateways['cod'] ) || ! WC()->cart ) {
		return $gateways;
	}

	$too_expensive = (float) WC()->cart->get_total( 'edit' ) > 50000;
	$needs_shipping = WC()->cart->needs_shipping();

	if ( $too_expensive || ! $needs_shipping ) {
		unset( $gateways['cod'] );
	}
	return $gateways;
}

// COD orders start as "processing". Put them on hold until the team confirms by phone.
add_filter( 'woocommerce_cod_process_payment_order_status', 'acme_cod_on_hold', 10, 2 );

function acme_cod_on_hold( string $status, WC_Order $order ): string {
	return 'on-hold';
}
```

## Order lifecycle hooks

| Hook | Fires when |
| --- | --- |
| `woocommerce_new_order` | An order is created (also in admin) |
| `woocommerce_checkout_order_processed` | Classic checkout finished creating the order |
| `woocommerce_store_api_checkout_order_processed` | Block checkout finished creating the order |
| `woocommerce_payment_complete` | A gateway reported a successful payment |
| `woocommerce_order_status_changed` | Any status change (`$order_id`, `$from`, `$to`, `$order`) |
| `woocommerce_order_status_{status}` | The order moved to that status, for example `woocommerce_order_status_completed` |
| `woocommerce_thankyou` | The thank you page renders (do not use it for important side effects: customers may never load it) |

```php
<?php
// Send the order to a courier when it moves to processing.
add_action( 'woocommerce_order_status_processing', 'acme_book_courier', 10, 2 );

function acme_book_courier( int $order_id, WC_Order $order ): void {
	if ( $order->get_meta( '_acme_courier_booked' ) ) {
		return; // Idempotent: status can be set to processing more than once.
	}

	// Book the shipment in the background so the status change stays fast.
	as_enqueue_async_action( 'acme_book_courier_async', array( 'order_id' => $order_id ), 'acme-store' );

	$order->update_meta_data( '_acme_courier_booked', 'queued' );
	$order->add_order_note( __( 'Courier booking queued.', 'acme-store' ) );
	$order->save();
}
```

Order notes (`add_order_note()`) are the best place to record what your extension did. Store owners read them, and support can follow what happened.

## Emails and template overrides

```php
<?php
// Add a line to customer emails, above the order table.
add_action( 'woocommerce_email_before_order_table', 'acme_email_cod_note', 10, 4 );

function acme_email_cod_note( WC_Order $order, bool $sent_to_admin, bool $plain_text, $email ): void {
	if ( $sent_to_admin || 'cod' !== $order->get_payment_method() ) {
		return;
	}
	$text = __( 'Please keep the exact amount ready. Our rider will call before delivery.', 'acme-store' );
	echo $plain_text ? esc_html( $text ) . "\n\n" : '<p>' . esc_html( $text ) . '</p>';
}
```

Templates in `wp-content/plugins/woocommerce/templates/` can be overridden by copying them into `your-theme/woocommerce/` with the same path. Prefer hooks: overridden templates become outdated when WooCommerce updates them, and **WooCommerce > Status** lists outdated copies with their version numbers. Override a template only when no hook can do the job, and review the list after every WooCommerce update.

## Currency and PKR formatting

WooCommerce supports the Pakistani rupee (`PKR`) out of the box. Set the currency, thousand separator and decimals under **WooCommerce > Settings > General**. Many stores in Pakistan show prices as `Rs 2,500` without decimals.

```php
<?php
// Show "Rs" instead of the default rupee sign.
add_filter( 'woocommerce_currency_symbol', 'acme_pkr_symbol', 10, 2 );

function acme_pkr_symbol( string $symbol, string $currency ): string {
	return 'PKR' === $currency ? 'Rs' : $symbol;
}

// Format an amount the same way WooCommerce does everywhere else.
echo wp_kses_post( wc_price( 2500 ) );

// Amount in a plain string (emails, SMS, WhatsApp messages).
$acme_amount = html_entity_decode( wp_strip_all_tags( wc_price( 2500, array( 'decimals' => 0 ) ) ) );
```

Always use `wc_price()` and the `get_*` methods of the order and product objects so prices respect the store settings, taxes and currency plugins.

## Checklist

- [ ] The plugin declares `Requires Plugins: woocommerce`, `WC requires at least` and `WC tested up to`.
- [ ] HPOS (`custom_order_tables`) and `cart_checkout_blocks` compatibility are declared after testing.
- [ ] Orders and products are read and written through `wc_get_order()`, `wc_get_product()`, `wc_get_orders()` and `save()`, never post meta or `WP_Query`.
- [ ] Checkout fields use the Additional Checkout Fields API for the block checkout, plus classic hooks if the store uses the shortcode checkout.
- [ ] Order side effects are idempotent and run in Action Scheduler when slow.
- [ ] Template overrides are a last resort and are checked under **WooCommerce > Status** after updates.
- [ ] Prices are formatted with `wc_price()`; PKR stores show the symbol and decimals the store expects.
