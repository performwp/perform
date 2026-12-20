<?php

use PHPUnit\Framework\TestCase;
use Perform\Modules\WooCommerce\WooManager;

final class Tests_WooCommerce_Manager extends TestCase {
	protected function setUp(): void {
		$GLOBALS['perform_test_options'] = [
			'perform_settings' => [
				'disable_woocommerce_assets'             => true,
				'disable_woocommerce_cart_fragmentation' => true,
				'disable_woocommerce_status'             => true,
				'disable_woocommerce_widgets'            => true,
			],
		];
	}

	protected function tearDown(): void {
		unset( $GLOBALS['perform_test_options'] );
	}

	public function test_should_not_load_when_woocommerce_is_inactive_even_if_settings_are_enabled() {
		$module = new WooManager();

		$this->assertFalse( $module->should_load() );
	}

	/**
	 * @runInSeparateProcess
	 * @preserveGlobalState disabled
	 */
	public function test_commerce_settings_drive_only_their_own_hook_when_active() {
		class_alias( self::class, 'WooCommerce' );
		$this->assertArrayHasKey( 'woocommerce', Perform\Admin\Settings\Menu::get_navigation_tabs() );
		$GLOBALS['perform_test_options']['perform_settings'] = [
			'enable_woocommerce_manager' => 1,
			'woocommerce_cache'          => 1,
		];
		$this->assertFalse( ( new WooManager() )->should_load() );
		$GLOBALS['perform_test_current_user_can'] = [ 'manage_options' => true ];
		$GLOBALS['perform_test_nonce_valid']      = true;
		$actions                                  = [
			'disable_woocommerce_status'             => [ 'wp_dashboard_setup', 'disable_status_metabox' ],
			'disable_woocommerce_assets'             => [ 'wp_enqueue_scripts', 'disable_assets' ],
			'disable_woocommerce_cart_fragmentation' => [ 'wp_enqueue_scripts', 'disable_cart_fragmentation' ],
			'disable_woocommerce_widgets'            => [ 'widgets_init', 'disable_widgets' ],
		];
		foreach ( $actions as $key => $action ) {
			$_POST = [
				'nonce' => 'valid',
				'data'  => wp_json_encode( array_merge( array_fill_keys( array_keys( $actions ), false ), [ $key => true ] ) ),
			];
			try {
				( new Perform\Admin\Settings\Menu() )->save_settings();
				$this->fail( 'Expected JSON response.' );
			} catch ( RuntimeException $error ) {
				$this->assertSame( 'perform_test_json_response', $error->getMessage() );
				$this->assertTrue( $GLOBALS['perform_test_json_response']['success'] );
			}
			$GLOBALS['perform_test_actions'] = [];
			( new Perform\Modules\Loader() )->register_modules( [ WooManager::class ] );
			$this->assertCount( 1, $GLOBALS['perform_test_actions'] );
			$this->assertSame( $action[0], $GLOBALS['perform_test_actions'][0]['hook'] );
			$this->assertSame( $action[1], $GLOBALS['perform_test_actions'][0]['callback'][1] );
			$this->assertSame( 1, get_option( 'perform_settings' )['woocommerce_cache'] );
		}
	}

	/**
	 * @runInSeparateProcess
	 * @preserveGlobalState disabled
	 */
	public function test_store_asset_rules_leave_store_pages_and_shared_scripts_intact() {
		require dirname( __DIR__ ) . '/fixtures/woocommerce-conditionals.php';
		$module                                  = new WooManager();
		$GLOBALS['perform_test_removed_styles']  = [];
		$GLOBALS['perform_test_removed_scripts'] = [];
		foreach ( [ 'woocommerce', 'cart', 'checkout', 'account_page', 'product', 'product_category', 'shop' ] as $page ) {
			$GLOBALS['perform_test_store_page'] = $page;
			$module->disable_assets();
			if ( in_array( $page, [ 'cart', 'checkout' ], true ) ) {
				$module->disable_cart_fragmentation();
			}
		}
		$this->assertSame( [], $GLOBALS['perform_test_removed_scripts'] );
		$this->assertSame( [], $GLOBALS['perform_test_removed_styles'] );
		$GLOBALS['perform_test_store_page'] = 'blog';
		$module->disable_assets();
		$this->assertContains( 'woocommerce-general', $GLOBALS['perform_test_removed_styles'] );
		$this->assertContains( 'wc-add-to-cart', $GLOBALS['perform_test_removed_scripts'] );
		foreach ( $GLOBALS['perform_test_removed_scripts'] as $handle ) {
			$this->assertMatchesRegularExpression( '/^(?:wc[-_]|woocommerce$)/', $handle );
		}
		$module->disable_cart_fragmentation();
		$this->assertContains( 'wc-cart-fragments', $GLOBALS['perform_test_removed_scripts'] );
	}

	public function test_callbacks_return_when_woocommerce_helpers_are_unavailable() {
		$module = new WooManager();

		$module->disable_assets();
		$module->disable_cart_fragmentation();
		$module->disable_widgets();

		$this->assertTrue( true );
	}
}
