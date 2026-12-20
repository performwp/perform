<?php
namespace Perform;

use Perform\Admin;
use Perform\Admin\Settings;
use Perform\Modules;
use Perform\Includes\Helpers;

// Bailout, if accessed directly.
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Loads and registers plugin functionality through WordPress hooks.
 *
 * @since 1.0.0
 */
final class Plugin {

	/**
	 * Registers functionality with WordPress hooks.
	 *
	 * @since  1.0.0
	 * @access public
	 *
	 * @return void
	 */
	public function register() {
		// Handle plugin activation and deactivation.
		register_activation_hook( PERFORM_PLUGIN_FILE, [ $this, 'activate' ] );
		register_deactivation_hook( PERFORM_PLUGIN_FILE, [ $this, 'deactivate' ] );

		// Register services used throughout the plugin.
		add_action( 'plugins_loaded', [ $this, 'register_services' ] );
	}

	/**
	 * Registers the individual services of the plugin.
	 *
	 * @since  1.0.0
	 * @access public
	 *
	 * @return void
	 */
	public function register_services() {
		// Load Freemius SDK.
		$this->load_freemius();

		// Ensure legacy settings are migrated to perform_settings.
		Settings\Migrator::maybe_migrate_legacy_settings();

		// REST routes and the frontend toolbar are also needed outside wp-admin.
		new Settings\SiteInventoryController();
		new Admin\Actions();

		// Load Frontend Files.
		new Includes\Actions();
		new Includes\Filters();

		$settings = Helpers::get_settings();
		$settings = is_array( $settings ) ? $settings : [];
		if ( is_admin() ) {
			$this->register_admin_services( $settings );
		}
		// The opt-in monitor also captures REST and cron requests.
		if ( ! empty( $settings['enable_admin_performance_monitor'] ) ) {
			new Settings\AdminPerformanceMonitor( $settings );
		}

		$loader = new Modules\Loader( $settings );

		$loader->register_modules( Modules\Registry::all() );
	}

	/**
	 * Register admin screens and their authenticated AJAX handlers.
	 *
	 * @param array<string, mixed> $settings Current site settings.
	 */
	private function register_admin_services( array $settings ): void {
		new Settings\Menu();
		new Admin\Filters();
		if ( ! empty( $settings['enable_admin_asset_audit'] ) ) {
			new Settings\AdminAssetAudit( $settings );
		}

		if ( wp_doing_ajax() ) {
			new Settings\AutoloadOptionsAuditController();
			new Settings\AutoloadOptionsManagerController();
			new Settings\AdminPerformanceMonitorController();
			new Settings\AdminAssetAuditController();
			new Settings\CronPressureAuditController();
			new Settings\ActionSchedulerAuditController();
		}
	}

	/**
	 * Loads the Freemius SDK.
	 *
	 * @since  1.4.0
	 * @access public
	 *
	 * @return void
	 */
	public function load_freemius() {
		// Include Freemius SDK.
		$perform_fs = fs_dynamic_init(
			[
				'id'             => '18658',
				'slug'           => 'perform',
				'type'           => 'plugin',
				'public_key'     => 'pk_d4518e758d9fc19cb25ffe77371fa',
				'is_premium'     => false,
				'has_addons'     => false,
				'has_paid_plans' => false,
				'menu'           => [
					'slug'   => 'perform_settings',
					'parent' => [
						'slug' => 'options-general.php',
					],
				],
			]
		);
	}

	/**
	 * Handles activation procedures during installation and updates.
	 *
	 * @since  1.0.0
	 * @access public
	 *
	 * @param bool $network_wide Optional. Whether the plugin is being enabled on
	 *                           all network sites or a single site. Default false.
	 *
	 * @return void
	 */
	public function activate( $network_wide = false ) {}

	/**
	 * Handles deactivation procedures.
	 *
	 * @since  1.0.0
	 * @access public
	 *
	 * @return void
	 */
	public function deactivate() {
		Modules\Cache\PreloadScheduler::clear();
	}
}
