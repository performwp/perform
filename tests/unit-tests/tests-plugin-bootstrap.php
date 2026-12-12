<?php

namespace Perform;

use Perform\Modules\Basic\AutosaveInterval;
use Perform\Modules\Basic\Heartbeat;
use Perform\Modules\Loader;
use Perform\Modules\Registry;
use PHPUnit\Framework\TestCase;

// These tests exercise the plugin composition root without starting the SDK.
function fs_dynamic_init( $config ) {
	return null;
}

final class Tests_Plugin_Bootstrap extends TestCase {
	protected function setUp(): void {
		$GLOBALS['perform_test_options']       = [ 'perform_settings' => [] ];
		$GLOBALS['perform_test_actions']       = [];
		$GLOBALS['perform_test_is_admin']      = false;
		$GLOBALS['perform_test_wp_doing_ajax'] = false;
	}

	protected function tearDown(): void {
		unset( $GLOBALS['perform_test_options'], $GLOBALS['perform_test_actions'], $GLOBALS['perform_test_is_admin'], $GLOBALS['perform_test_wp_doing_ajax'] );
	}

	public function test_frontend_retains_toolbar_and_rest_but_skips_admin_controllers(): void {
		( new Plugin() )->register_services();
		$hooks = array_column( $GLOBALS['perform_test_actions'], 'hook' );
		$this->assertContains( 'rest_api_init', $hooks );
		$this->assertContains( 'admin_bar_menu', $hooks );
		// PageCache also uses admin_menu for its legacy route.
		foreach ( $GLOBALS['perform_test_actions'] as $action ) {
			if ( 'admin_menu' === $action['hook'] ) {
				$this->assertNotInstanceOf( Admin\Settings\Menu::class, $action['callback'][0] );
			}
		}
		$this->assertNotContains( 'wp_ajax_perform_save_settings', $hooks );
		$this->assertNotContains( 'wp_ajax_perform_list_autoload_options', $hooks );
	}

	public function test_ajax_retains_settings_and_diagnostic_actions(): void {
		$GLOBALS['perform_test_is_admin']      = true;
		$GLOBALS['perform_test_wp_doing_ajax'] = true;
		( new Plugin() )->register_services();
		$hooks = array_column( $GLOBALS['perform_test_actions'], 'hook' );
		$this->assertContains( 'wp_ajax_perform_save_settings', $hooks );
		$this->assertContains( 'wp_ajax_perform_list_autoload_options', $hooks );
		$this->assertContains( 'wp_ajax_perform_refresh_cron_pressure_audit', $hooks );
	}

	public function test_deactivation_clears_only_cache_preload_jobs(): void {
		$GLOBALS['perform_test_scheduled_events'] = [
			'perform_cache_preload_event'          => 1,
			'perform_cache_preload_continue_event' => 2,
			'perform_cache_sitemap_seed_event'     => 3,
			'other_plugin'                         => 4,
		];
		( new Plugin() )->deactivate();
		$this->assertSame( [ 'other_plugin' => 4 ], $GLOBALS['perform_test_scheduled_events'] );
		unset( $GLOBALS['perform_test_scheduled_events'] );
	}

	public function test_heartbeat_waits_for_scripts_and_retains_editor_frequency(): void {
		$module = new Heartbeat(
			[
				'disable_heartbeat'   => 'allow_posts',
				'heartbeat_frequency' => '45',
			]
		);
		$module->register();
		$this->assertSame( [ 'admin_enqueue_scripts', 'wp_enqueue_scripts', 'login_enqueue_scripts', 'heartbeat_settings' ], array_column( $GLOBALS['perform_test_actions'], 'hook' ) );
		$this->assertSame( [ 'interval' => 45 ], $module->heartbeat_frequency( [] ) );
	}

	public function test_editor_interval_rejects_unknown_or_unset_values(): void {
		foreach ( [ '', false, null, -1, '120seconds', 60, 301, [ 120 ] ] as $invalid ) {
			$this->assertFalse( ( new AutosaveInterval( [ 'autosave_interval' => $invalid ] ) )->should_load() );
		}
	}

	/**
	 * @runInSeparateProcess
	 * @preserveGlobalState disabled
	 */
	public function test_interval_is_applied_by_the_registry_before_core_defaults(): void {
		$this->assertContains( AutosaveInterval::class, Registry::all() );
		( new Loader( [ 'autosave_interval' => '180' ] ) )->register_modules( Registry::all() );
		$this->assertSame( 180, AUTOSAVE_INTERVAL );
	}

	/**
	 * @runInSeparateProcess
	 * @preserveGlobalState disabled
	 */
	public function test_existing_site_interval_takes_precedence(): void {
		define( 'AUTOSAVE_INTERVAL', 75 );
		$module = new AutosaveInterval( [ 'autosave_interval' => 120 ] );
		$this->assertFalse( $module->should_load() );
		$module->register();
		$this->assertSame( 75, AUTOSAVE_INTERVAL );
	}
}
