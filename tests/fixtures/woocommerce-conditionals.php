<?php
// Loaded only in an isolated test process so other tests can simulate an absent store.
function is_woocommerce() {
	return 'woocommerce' === $GLOBALS['perform_test_store_page'];
}

function is_cart() {
	return 'cart' === $GLOBALS['perform_test_store_page'];
}

function is_checkout() {
	return 'checkout' === $GLOBALS['perform_test_store_page'];
}

function is_account_page() {
	return 'account_page' === $GLOBALS['perform_test_store_page'];
}

function is_product() {
	return 'product' === $GLOBALS['perform_test_store_page'];
}

function is_product_category() {
	return 'product_category' === $GLOBALS['perform_test_store_page'];
}

function is_shop() {
	return 'shop' === $GLOBALS['perform_test_store_page'];
}

function wp_dequeue_script( $handle ) {
	$GLOBALS['perform_test_removed_scripts'][] = $handle;
}

function wp_dequeue_style( $handle ) {
	$GLOBALS['perform_test_removed_styles'][] = $handle;
}
