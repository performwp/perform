<?php
/**
 * Perform | Heartbeat Module
 *
 * @package Perform
 * @subpackage Modules
 * @author PerformWP <hello@performwp.com>
 */

namespace Perform\Modules\Basic;

use Perform\Modules\AbstractModule;

// Bailout, if accessed directly.
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Heartbeat Module Class.
 *
 * @since 2.0.0
 */
class Heartbeat extends AbstractModule {

	/**
	 * Determine whether this module should be loaded.
	 *
	 * @return bool
	 */
	public function should_load(): bool {
		return ! empty( $this->settings['disable_heartbeat'] ) || ! empty( $this->settings['heartbeat_frequency'] );
	}

	/**
	 * Register hooks and filters for this module.
	 *
	 * @return void
	 */
	public function register(): void {
		$mode = $this->settings['disable_heartbeat'] ?? '';
		if ( '' !== $mode ) {
			// Deregister only when scripts are available, never during plugins_loaded.
			foreach ( [ 'admin_enqueue_scripts', 'wp_enqueue_scripts', 'login_enqueue_scripts' ] as $hook ) {
				add_action( $hook, [ $this, 'disable_heartbeat' ], 100 );
			}
		}

		// Limit Heartbeat frequency when appropriate.
		if ( 'disable_everywhere' !== $mode && ! empty( $this->settings['heartbeat_frequency'] ) ) {
			add_filter( 'heartbeat_settings', [ $this, 'heartbeat_frequency' ] );
		}
	}

	/**
	 * Disable Heartbeat.
	 *
	 * @since  2.0.0
	 * @access public
	 *
	 * @return void
	 */
	public function disable_heartbeat() {
		$disable_heartbeat = $this->settings['disable_heartbeat'] ?? '';

		if ( 'disable_everywhere' === $disable_heartbeat ) {
			wp_deregister_script( 'heartbeat' );
		} elseif ( 'disable_on_dashboard_page' === $disable_heartbeat ) {
			global $pagenow;

			if ( is_admin() && 'index.php' === $pagenow ) {
				wp_deregister_script( 'heartbeat' );
			}
		} elseif ( 'allow_only_on_post_edit_pages' === $disable_heartbeat || 'allow_posts' === $disable_heartbeat ) {
			global $pagenow;

			if ( 'post.php' !== $pagenow && 'post-new.php' !== $pagenow ) {
				wp_deregister_script( 'heartbeat' );
			}
		}
	}

	/**
	 * Heartbeat frequency.
	 *
	 * @param array $settings Heartbeat settings.
	 *
	 * @since  2.0.0
	 * @access public
	 *
	 * @return array
	 */
	public function heartbeat_frequency( $settings ) {
		$heartbeat_frequency = $this->settings['heartbeat_frequency'] ?? '';

		if ( ! empty( $heartbeat_frequency ) ) {
			$settings['interval'] = intval( $heartbeat_frequency );
		}

		return $settings;
	}
}
