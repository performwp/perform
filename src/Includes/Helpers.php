<?php
/**
 * Perform | Helpers
 *
 * @since 2.0.0
 *
 * @package Perform
 * @subpackage Includes
 * @author Mehul Gohil <hello@mehulgohil.com>
 */

namespace Perform\Includes;

use const WP_CONTENT_FOLDERNAME;

// Bailout, if accessed directly.
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Helper Class.
 *
 * @since 2.0.0
 *
 * @return void
 */
class Helpers {

	/**
	 * Has Network Access.
	 *
	 * @since  2.0.0
	 * @access public
	 *
	 * @return bool
	 */
	public static function has_network_access() {
		// Bailout, if not Multi-Site instance.
		if ( ! is_multisite() ) {
			return true;
		}

		$network = get_site_option( 'perform_network' );

		if (
			! is_super_admin() &&
			! empty( $network['access'] ) &&
			'super' === $network['access']
		) {
			return false;
		}

		return true;
	}

	/**
	 * Get the value of a settings field.
	 *
	 * @param string $option  Settings field name.
	 * @param string $section The section name this field belongs to.
	 * @param mixed  $default Default value if it's not found.
	 *
	 * @since  2.0.0
	 * @access public
	 *
	 * @return mixed
	 */
	// phpcs:ignore Universal.NamingConventions.NoReservedKeywordParameterNames.defaultFound -- Preserve public parameter name for named-argument compatibility.
	public static function get_option( $option, $section, $default = '' ) {
		$options = get_option( $section );

		if ( is_array( $options ) && array_key_exists( $option, $options ) ) {
			return $options[ $option ];
		}

		// Backward-compatible fallback for modules migrated to consolidated settings.
		if ( 'perform_settings' !== $section ) {
			$settings = get_option( 'perform_settings' );
			if ( is_array( $settings ) && array_key_exists( $option, $settings ) ) {
				return $settings[ $option ];
			}
		}

		return $default;
	}

	/**
	 * Check if radio(enabled/disabled) and checkbox(on) is active or not.
	 *
	 * @param string $value        Value.
	 * @param string $compare_with Compare With.
	 *
	 * @since  2.0.0
	 * @access public
	 *
	 * @return bool
	 */
	public static function is_settings_enabled( $value, $compare_with = '' ) {
		if ( ! is_null( $compare_with ) ) {
			if ( is_array( $compare_with ) ) {
				return in_array( $value, $compare_with, true );
			}

			return ( $value === $compare_with );
		}

		return ( in_array( $value, [ 'enabled', 'on', 'yes' ], true ) ? true : false );
	}

	/**
	 * Is Assets Manager Enabled?
	 *
	 * @since  2.0.0
	 * @access public
	 *
	 * @return bool
	 */
	public static function is_assets_manager_enabled() {
		return self::get_option( 'enable_assets_manager', 'perform_settings', false );
	}

	/**
	 * Is WooCommerce Active?
	 *
	 * @since  2.0.0
	 * @access public
	 *
	 * @return bool
	 */
	public static function is_woocommerce_active() {
		$is_active = false;

		// Return true when WooCommerce plugin is active.
		if ( class_exists( 'WooCommerce' ) ) {
			$is_active = true;
		}

		return $is_active;
	}

	/**
	 * Clean variables using `sanitize_text_field`.
	 * Arrays are cleaned recursively. Non-scalar values are ignored.
	 *
	 * @param string|array $var Sanitize the variable.
	 *
	 * @since  2.0.0
	 * @access public
	 *
	 * @return string|array
	 */
	// phpcs:ignore Universal.NamingConventions.NoReservedKeywordParameterNames.varFound -- Preserve public parameter name for named-argument compatibility.
	public static function clean( $var ) {
		if ( is_array( $var ) ) {
			// Recursively clean array values by calling this same method.
			return array_map( [ __CLASS__, 'clean' ], $var );
		}

		return is_scalar( $var ) ? sanitize_text_field( wp_unslash( $var ) ) : $var;
	}

	/**
	 * This function will return the content directory name.
	 *
	 * @since  2.0.0
	 * @access public
	 *
	 * @return string
	 */
	public static function get_content_dir_name() {
		return defined( 'WP_CONTENT_FOLDERNAME' ) ? WP_CONTENT_FOLDERNAME : 'wp-content';
	}

	/**
	 * Can Display Assets Manager.
	 *
	 * @since  2.0.0
	 * @access public
	 *
	 * @return bool
	 */
	public static function can_display_assets_manager() {
		if ( isset( $_GET['perform'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only display toggle.
			return true;
		}

		return false;
	}

	/**
	 * Get current tab.
	 *
	 * This function will be used only in admin.
	 *
	 * @since  2.0.0
	 * @access public
	 *
	 * @return string
	 */
	public static function get_current_tab() {
		$screen      = get_current_screen();
		$current_tab = ! empty( $_GET['tab'] ) ? sanitize_key( wp_unslash( $_GET['tab'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only settings tab selection.

		if ( 'settings_page_perform_settings' === $screen->id ) {
			$current_tab = ! empty( $current_tab ) ? $current_tab : 'general';
		}

		return $current_tab;
	}

	/**
	 * Get Admin Settings.
	 *
	 * @since  2.0.0
	 * @access public
	 *
	 * @return array
	 */
	public static function get_settings() {
		return get_option( 'perform_settings' );
	}

	/**
	 * Find a field definition by its id across all tabs/cards.
	 *
	 * @param string $id Field id to look up.
	 *
	 * @return array|null Field definition array or null if not found.
	 */
	public static function find_field_by_id( $id ) {
		return self::index_settings_fields( self::get_settings_fields() )[ $id ] ?? null;
	}

	/**
	 * Index one localized schema per operation, not per submitted key.
	 *
	 * @param array<string, mixed> $fields Settings grouped by tab and card.
	 * @return array<string, array<string, mixed>>
	 */
	public static function index_settings_fields( array $fields ): array {
		$index = [];
		foreach ( $fields as $cards ) {
			foreach ( $cards as $card ) {
				foreach ( $card['fields'] ?? [] as $field ) {
					if ( isset( $field['id'], $field['type'] ) ) {
						$index[ $field['id'] ] = $field;
					}
				}
			}
		}
		return $index;
	}

	/**
	 * Get settings tabs for the settings page.
	 *
	 * @since 2.0.0
	 * @access public
	 *
	 * @return array
	 */
	public static function get_settings_tabs() {
		$tabs = [
			'general'  => 'General',
			'bloat'    => 'Bloat',
			'assets'   => 'Assets',
			'cdn'      => 'CDN',
			'cache'    => 'Cache',
			'advanced' => 'Advanced',
		];

		// Add WooCommerce tab if WooCommerce is active.
		if ( self::is_woocommerce_active() ) {
			$tabs['woocommerce'] = 'WooCommerce';
		}

		// Translate only after init to avoid early just-in-time translation loading.
		if ( did_action( 'init' ) ) {
			$tabs['general']  = esc_html__( 'General', 'perform' );
			$tabs['bloat']    = esc_html__( 'Bloat', 'perform' );
			$tabs['assets']   = esc_html__( 'Assets', 'perform' );
			$tabs['cdn']      = esc_html__( 'CDN', 'perform' );
			$tabs['cache']    = esc_html__( 'Cache', 'perform' );
			$tabs['advanced'] = esc_html__( 'Advanced', 'perform' );

			if ( isset( $tabs['woocommerce'] ) ) {
				$tabs['woocommerce'] = esc_html__( 'WooCommerce', 'perform' );
			}
		}

		//return $tabs;
		return apply_filters( 'perform_settings_tabs', $tabs );
	}

	/**
	 * Get settings fields for the settings page, grouped by tab and card.
	 *
	 * @since 2.0.0
	 * @access public
	 *
	 * @return array
	 */
	public static function get_settings_fields() {
		// Generate UTM args for help links.
		$utm_args = [
			'utm_source'   => 'admin-settings',
			'utm_medium'   => 'plugin',
			'utm_campaign' => 'perform',
		];

		// Settings Fields.
		return [
			'general'     => [
				[
					'title'       => esc_html__( 'General Settings', 'perform' ),
					'description' => esc_html__( 'Configure general performance settings for your WordPress site.', 'perform' ),
					'fields'      => [
						[
							'id'        => 'enable_ssl',
							'type'      => 'toggle',
							'name'      => esc_html__( 'Redirect visitors to HTTPS', 'perform' ),
							'desc'      => esc_html__( 'Redirect public page requests from HTTP to HTTPS. Check that your site works over HTTPS before turning this on.', 'perform' ),
							'help_link' => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/force-ssl'
								)
							),
						],
						[
							'id'        => 'enable_navigation_menu_cache',
							'type'      => 'toggle',
							'name'      => esc_html__( 'Enable Menu Cache', 'perform' ),
							'desc'      => esc_html__( 'Reuse the HTML for navigation menus instead of rebuilding them on each eligible page request.', 'perform' ),
							'help_link' => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/menu-cache'
								)
							),
						],
					],
				],
			],
			'bloat'       => [
				[
					'title'       => esc_html__( 'Frontend Optimization', 'perform' ),
					'description' => esc_html__( 'Choose which scripts, styles, and metadata WordPress includes on your public pages.', 'perform' ),
					'fields'      => [
						[
							'id'        => 'disable_emojis',
							'type'      => 'toggle',
							'name'      => __( 'Disable Emojis', 'perform' ),
							'desc'      => __( 'Remove WordPress emoji support scripts and styles. Devices can still display the emoji they support.', 'perform' ),
							'help_link' => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/disable-emojis'
								)
							),
						],
						[
							'id'        => 'disable_embeds',
							'type'      => 'toggle',
							'name'      => esc_html__( 'Disable Embeds', 'perform' ),
							'desc'      => esc_html__( 'Turn off WordPress embed discovery and related scripts. Check any posts or sites that rely on embedded previews.', 'perform' ),
							'help_link' => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/disable-embeds'
								)
							),
						],
						[
							'id'        => 'remove_query_strings',
							'type'      => 'toggle',
							'name'      => esc_html__( 'Remove Query Strings', 'perform' ),
							'desc'      => esc_html__( 'Remove the version parameter and anything after it from public script and stylesheet URLs. Visitors may keep an older file after an update.', 'perform' ),
							'help_link' => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/remove-query-strings'
								)
							),
						],
						[
							'id'        => 'remove_jquery_migrate',
							'type'      => 'toggle',
							'name'      => esc_html__( 'Remove jQuery Migrate', 'perform' ),
							'desc'      => esc_html__( 'Stop loading jQuery Migrate on public pages. Test older themes and plugins that rely on it.', 'perform' ),
							'help_link' => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/remove-jquery-migrate'
								)
							),
						],
						[
							'id'        => 'disable_dashicons',
							'type'      => 'toggle',
							'name'      => esc_html__( 'Disable Dashicons', 'perform' ),
							'desc'      => esc_html__( 'Prevents loading the dashicons.css icon font on the frontend for non-logged-in visitors.', 'perform' ),
							'help_link' => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/disable-dashicons'
								)
							),
						],
						[
							'id'        => 'hide_wp_version',
							'type'      => 'toggle',
							'name'      => esc_html__( 'Hide WP Version', 'perform' ),
							'desc'      => esc_html__( 'Removes the WordPress version meta tag from the page source, reducing page markup size slightly.', 'perform' ),
							'help_link' => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/hide-wp-version'
								)
							),
						],
						[
							'id'        => 'remove_wlwmanifest_link',
							'type'      => 'toggle',
							'name'      => esc_html__( 'Remove wlwmanifest Link', 'perform' ),
							'desc'      => esc_html__( 'Removes the Windows Live Writer manifest tag, an obsolete feature unused on modern sites.', 'perform' ),
							'help_link' => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/remove-wlwmanifest-link'
								)
							),
						],
						[
							'id'        => 'remove_rsd_link',
							'type'      => 'toggle',
							'name'      => esc_html__( 'Remove RSD Link', 'perform' ),
							'desc'      => esc_html__( 'Removes the Real Simple Discovery (RSD) tag used by remote publishing tools.', 'perform' ),
							'help_link' => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/remove-rsd-link'
								)
							),
						],
						[
							'id'        => 'remove_shortlink',
							'type'      => 'toggle',
							'name'      => esc_html__( 'Remove Shortlink', 'perform' ),
							'desc'      => esc_html__( 'Removes the rel="shortlink" tag generated for posts to reduce unnecessary metadata output.', 'perform' ),
							'help_link' => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/remove-shortlink'
								)
							),
						],
					],
				],
				[
					'title'       => esc_html__( 'Network Requests and Endpoints', 'perform' ),
					'description' => esc_html__( 'Control XML-RPC publishing and REST API discovery links. Check which integrations your site uses first.', 'perform' ),
					'fields'      => [
						[
							'id'        => 'disable_xmlrpc',
							'type'      => 'toggle',
							'name'      => esc_html__( 'Disable XML-RPC', 'perform' ),
							'desc'      => esc_html__( 'Disables WordPress XML-RPC functionality, which handles remote publishing and pingbacks, saving processing overhead.', 'perform' ),
							'help_link' => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/disable-xmlrpc'
								)
							),
						],
						[
							'id'        => 'remove_rest_api_links',
							'type'      => 'toggle',
							'name'      => esc_html__( 'Remove REST API Links', 'perform' ),
							'desc'      => esc_html__( 'Removes REST API discovery links from the site header and page responses, reducing unnecessary HTTP headers.', 'perform' ),
							'help_link' => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/disable-wordpress-rest-api/'
								)
							),
						],
					],
				],
				[
					'title'       => esc_html__( 'Feed and Discovery Optimization', 'perform' ),
					'description' => esc_html__( 'Choose whether readers can subscribe to feeds and whether browsers can discover them.', 'perform' ),
					'fields'      => [
						[
							'id'        => 'disable_rss_feeds',
							'type'      => 'toggle',
							'name'      => esc_html__( 'Disable RSS Feeds', 'perform' ),
							'desc'      => esc_html__( 'Show a feed-unavailable message instead of a feed. Subscribers will no longer receive updates.', 'perform' ),
							'help_link' => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/disable-rss-feeds'
								)
							),
						],
						[
							'id'        => 'remove_feed_links',
							'type'      => 'toggle',
							'name'      => esc_html__( 'Remove RSS Feed Links', 'perform' ),
							'desc'      => esc_html__( 'Removes all RSS feed link tags from the site’s header.', 'perform' ),
							'help_link' => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/remove-rss-feed-links'
								)
							),
						],
					],
				],
				[
					'title'       => esc_html__( 'Editor and Backend Performance', 'perform' ),
					'description' => esc_html__( 'Adjust background requests, revisions, and autosaves. These changes can affect people editing posts.', 'perform' ),
					'fields'      => [
						[
							'id'        => 'disable_self_pingbacks',
							'type'      => 'toggle',
							'name'      => esc_html__( 'Disable Self Pingbacks', 'perform' ),
							'desc'      => esc_html__( 'Prevents WordPress from sending self-pingbacks when linking to your own posts.', 'perform' ),
							'help_link' => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/disable-self-pingbacks'
								)
							),
						],
						[
							'id'        => 'disable_password_strength_meter',
							'type'      => 'toggle',
							'name'      => esc_html__( 'Disable Password Strength Meter', 'perform' ),
							'desc'      => esc_html__( 'Stop loading the WordPress password strength meter. Check password forms on your site and in the admin before enabling.', 'perform' ),
							'help_link' => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/disable-password-strength-meter'
								)
							),
						],
						[
							'id'        => 'disable_heartbeat',
							'type'      => 'select',
							'name'      => esc_html__( 'Disable Heartbeat', 'perform' ),
							'options'   => [
								''                   => esc_html__( 'Default', 'perform' ),
								'disable_everywhere' => esc_html__( 'Disable Everywhere', 'perform' ),
								'allow_posts'        => esc_html__( 'Only Allow When Editing Posts/Pages', 'perform' ),
							],
							'desc'      => esc_html__( 'Heartbeat supports editor autosaves, post locking, and login checks. Disabling it everywhere can interrupt these features.', 'perform' ),
							'help_link' => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/disable-heartbeat'
								)
							),
						],
						[
							'id'        => 'heartbeat_frequency',
							'type'      => 'select',
							'name'      => esc_html__( 'Heartbeat Frequency', 'perform' ),
							'options'   => [
								''   => esc_html__( 'WordPress default', 'perform' ),
								'30' => esc_html__( '30 Seconds', 'perform' ),
								'45' => esc_html__( '45 Seconds', 'perform' ),
								'60' => esc_html__( '60 Seconds', 'perform' ),
							],
							'desc'      => esc_html__( 'A longer interval sends fewer background requests. The default leaves WordPress in control.', 'perform' ),
							'help_link' => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/disable-heartbeat'
								)
							),
						],
						[
							'id'        => 'limit_post_revisions',
							'type'      => 'select',
							'name'      => esc_html__( 'Limit Post Revisions', 'perform' ),
							'options'   => [
								''      => esc_html__( 'Default', 'perform' ),
								'false' => esc_html__( 'Disable Post Revisions', 'perform' ),
								'1'     => '1',
								'2'     => '2',
								'3'     => '3',
								'4'     => '4',
								'5'     => '5',
								'10'    => '10',
								'15'    => '15',
								'20'    => '20',
								'25'    => '25',
								'30'    => '30',
							],
							'desc'      => esc_html__( 'Limits the number of post revisions stored in the database to prevent bloat.', 'perform' ),
							'help_link' => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/limit-post-revisions'
								)
							),
						],
						[
							'id'        => 'autosave_interval',
							'type'      => 'select',
							'name'      => esc_html__( 'Autosave Interval', 'perform' ),
							'options'   => [
								''    => esc_html__( '1 Minute', 'perform' ) . ' (' . esc_html__( 'Default', 'perform' ) . ')',
								'120' => esc_html__( '2 Minutes', 'perform' ),
								'180' => esc_html__( '3 Minutes', 'perform' ),
								'240' => esc_html__( '4 Minutes', 'perform' ),
								'300' => esc_html__( '5 Minutes', 'perform' ),
							],
							'desc'      => esc_html__( 'Choose how often WordPress saves a draft while you edit. Longer intervals can leave more changes unsaved. A site-defined interval takes precedence.', 'perform' ),
							'help_link' => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/autosave-intervals'
								)
							),
						],
					],
				],
			],
			'assets'      => [
				[
					'title'       => esc_html__( 'Assets Optimization', 'perform' ),
					'description' => esc_html__( 'Settings to manage asset loading and optimization.', 'perform' ),
					'fields'      => [
						[
							'id'        => 'enable_assets_manager',
							'type'      => 'toggle',
							'name'      => esc_html__( 'Enable Assets Manager', 'perform' ),
							'desc'      => esc_html__( 'Choose which scripts and styles to unload on specific pages using the Assets Manager.', 'perform' ),
							'help_link' => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/assets-manager'
								)
							),
						],
						[
							'id'        => 'dns_prefetch',
							'type'      => 'textarea',
							'name'      => esc_html__( 'DNS Prefetch', 'perform' ),
							'desc'      => esc_html__( 'Ask browsers to look up external domains early. Enter one domain per line, for example //cdn.example.com.', 'perform' ),
							'help_link' => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/dns-prefetch'
								)
							),
						],
						[
							'id'        => 'preconnect',
							'type'      => 'textarea',
							'name'      => esc_html__( 'Preconnect', 'perform' ),
							'desc'      => esc_html__( 'Ask browsers to connect early to servers your pages use. Enter one origin per line, for example https://cdn.example.com.', 'perform' ),
							'help_link' => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/preconnect'
								)
							),
						],
					],
				],
			],
			'cdn'         => [
				[
					'title'       => esc_html__( 'CDN Settings', 'perform' ),
					'description' => esc_html__( 'Settings to manage CDN configurations.', 'perform' ),
					'fields'      => [
						[
							'id'        => 'enable_cdn',
							'type'      => 'toggle',
							'name'      => esc_html__( 'Enable CDN', 'perform' ),
							'desc'      => esc_html__( 'Rewrite eligible file URLs to use the CDN address below.', 'perform' ),
							'help_link' => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/cdn-manager'
								)
							),
						],
						[
							'id'        => 'cdn_url',
							'type'      => 'text',
							'name'      => esc_html__( 'CDN URL', 'perform' ),
							'desc'      => esc_html__( 'Enter the address that serves your files, for example https://cdn.example.com.', 'perform' ),
							'help_link' => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/cdn-manager'
								)
							),
						],
						[
							'id'        => 'cdn_directories',
							'type'      => 'text',
							'name'      => esc_html__( 'Included Directories', 'perform' ),
							'desc'      => esc_html__( 'Enter any directories you would like to be included in CDN rewriting, separated by commas (,). Default: wp-content,wp-includes', 'perform' ),
							'help_link' => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/cdn-rewrite'
								)
							),
						],
						[
							'id'        => 'cdn_exclusions',
							'type'      => 'text',
							'name'      => esc_html__( 'CDN Exclusions', 'perform' ),
							'desc'      => esc_html__( 'Enter any directories or file extensions you would like to be excluded from CDN rewriting, separated by commas (,). Default: .php', 'perform' ),
							'help_link' => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/cdn-rewrite'
								)
							),
						],
					],
				],
			],
			'cache'       => [
				[
					'title'       => esc_html__( 'Full-Page Cache', 'perform' ),
					'description' => esc_html__( 'Enable full-page caching with stale-while-revalidate and stampede protection.', 'perform' ),
					'fields'      => [
						[
							'id'        => 'enable_page_cache',
							'type'      => 'toggle',
							'name'      => esc_html__( 'Enable Full-Page Cache', 'perform' ),
							'desc'      => esc_html__( 'Caches full HTML responses for anonymous visitors.', 'perform' ),
							'help_link' => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/page-cache'
								)
							),
						],
						[
							'id'        => 'page_cache_ttl',
							'type'      => 'select',
							'default'   => '3600',
							'name'      => esc_html__( 'Cache lifetime', 'perform' ),
							'options'   => [
								'300'   => esc_html__( '5 Minutes', 'perform' ),
								'900'   => esc_html__( '15 Minutes', 'perform' ),
								'1800'  => esc_html__( '30 Minutes', 'perform' ),
								'3600'  => esc_html__( '1 Hour', 'perform' ),
								'21600' => esc_html__( '6 Hours', 'perform' ),
								'86400' => esc_html__( '24 Hours', 'perform' ),
							],
							'desc'      => esc_html__( 'How long a page remains fresh before becoming stale.', 'perform' ),
							'help_link' => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/page-cache'
								)
							),
						],
						[
							'id'        => 'page_cache_swr_ttl',
							'type'      => 'select',
							'default'   => '21600',
							'name'      => esc_html__( 'Serve expired pages for', 'perform' ),
							'options'   => [
								'900'   => esc_html__( '15 Minutes', 'perform' ),
								'1800'  => esc_html__( '30 Minutes', 'perform' ),
								'3600'  => esc_html__( '1 Hour', 'perform' ),
								'21600' => esc_html__( '6 Hours', 'perform' ),
								'43200' => esc_html__( '12 Hours', 'perform' ),
								'86400' => esc_html__( '24 Hours', 'perform' ),
							],
							'desc'      => esc_html__( 'After a cached page expires, choose how long visitors can receive the previous copy while it refreshes.', 'perform' ),
							'help_link' => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/page-cache'
								)
							),
						],
						[
							'id'        => 'cache_separate_query_params',
							'type'      => 'text',
							'name'      => esc_html__( 'Separate Query Params', 'perform' ),
							'desc'      => esc_html__( 'Comma-separated query keys that should generate separate cache entries. When this list is set, other query keys share the same cache entry. Use query bypass rules for dynamic requests. Tracking params are ignored automatically.', 'perform' ),
							'help_link' => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/page-cache-query-params'
								)
							),
						],
						[
							'id'          => 'cache_bypass_exact_paths',
							'type'        => 'textarea',
							'name'        => esc_html__( 'Bypass Exact Paths', 'perform' ),
							'desc'        => esc_html__( 'One URL path per line that should bypass full-page cache exactly, such as /account/dashboard.', 'perform' ),
							'placeholder' => "/account/dashboard\n/members-only",
							'rows'        => 4,
							'help_link'   => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/page-cache-exclusions'
								)
							),
						],
						[
							'id'          => 'cache_bypass_path_prefixes',
							'type'        => 'textarea',
							'name'        => esc_html__( 'Bypass Path Prefixes', 'perform' ),
							'desc'        => esc_html__( 'One URL path prefix per line that should bypass full-page cache, such as /checkout or /private.', 'perform' ),
							'placeholder' => "/checkout\n/private",
							'rows'        => 4,
							'help_link'   => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/page-cache-exclusions'
								)
							),
						],
						[
							'id'          => 'cache_bypass_query_params',
							'type'        => 'textarea',
							'name'        => esc_html__( 'Bypass Query Keys', 'perform' ),
							'desc'        => esc_html__( 'Query keys that should bypass cache reads and writes entirely. This is separate from query keys that create separate cache entries.', 'perform' ),
							'placeholder' => "preview_token\nab_variant",
							'rows'        => 4,
							'help_link'   => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/page-cache-exclusions'
								)
							),
						],
						[
							'id'          => 'cache_bypass_cookie_names',
							'type'        => 'textarea',
							'name'        => esc_html__( 'Bypass Cookie Names', 'perform' ),
							'desc'        => esc_html__( 'Cookie names that should bypass cache reads and writes. Cookie values are never needed for matching.', 'perform' ),
							'placeholder' => "membership_session\nexperiment_override",
							'rows'        => 4,
							'help_link'   => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/page-cache-exclusions'
								)
							),
						],
						[
							'id'          => 'cache_bypass_cookie_prefixes',
							'type'        => 'textarea',
							'name'        => esc_html__( 'Bypass Cookie Prefixes', 'perform' ),
							'desc'        => esc_html__( 'Cookie name prefixes that should bypass cache reads and writes, such as wp-postpass_ or custom_session_.', 'perform' ),
							'placeholder' => "wp-postpass_\ncustom_session_",
							'rows'        => 4,
							'help_link'   => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/page-cache-exclusions'
								)
							),
						],
					],
				],
				[
					'title'       => esc_html__( 'Preload and Observability', 'perform' ),
					'description' => esc_html__( 'Warm cache from sitemaps and monitor cache effectiveness.', 'perform' ),
					'fields'      => [
						[
							'id'        => 'enable_cache_preload',
							'type'      => 'toggle',
							'name'      => esc_html__( 'Enable Adaptive Preloader', 'perform' ),
							'desc'      => esc_html__( 'Warm the cache for pages in your sitemap and pages that often miss the cache. Perform adjusts the request rate to server load.', 'perform' ),
							'help_link' => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/page-cache-preload'
								)
							),
						],
						[
							'id'        => 'cache_slow_request_threshold_ms',
							'type'      => 'select',
							'default'   => '1200',
							'name'      => esc_html__( 'Slow Request Threshold', 'perform' ),
							'options'   => [
								'500'  => esc_html__( '500ms', 'perform' ),
								'800'  => esc_html__( '800ms', 'perform' ),
								'1200' => esc_html__( '1200ms', 'perform' ),
								'2000' => esc_html__( '2000ms', 'perform' ),
							],
							'desc'      => esc_html__( 'Show uncached requests that exceed this time in the cache activity report.', 'perform' ),
							'help_link' => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/page-cache-observability'
								)
							),
						],
					],
				],
				[
					'title'       => esc_html__( 'Cloudflare', 'perform' ),
					'description' => esc_html__( 'Sync local cache purge events to Cloudflare (free-tier friendly).', 'perform' ),
					'fields'      => [
						[
							'id'        => 'enable_cloudflare_cache_sync',
							'type'      => 'toggle',
							'name'      => esc_html__( 'Enable Cloudflare Cache Sync', 'perform' ),
							'desc'      => esc_html__( 'Purge Cloudflare URLs when Perform purges local cache.', 'perform' ),
							'help_link' => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/cloudflare-cache-sync'
								)
							),
						],
						[
							'id'        => 'cloudflare_zone_id',
							'type'      => 'text',
							'name'      => esc_html__( 'Cloudflare Zone ID', 'perform' ),
							'desc'      => esc_html__( 'Your Cloudflare Zone ID.', 'perform' ),
							'help_link' => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/cloudflare-cache-sync'
								)
							),
						],
						[
							'id'        => 'cloudflare_api_token',
							'type'      => 'text',
							'name'      => esc_html__( 'Cloudflare API Token', 'perform' ),
							'desc'      => esc_html__( 'API token with Zone:Cache Purge permission.', 'perform' ),
							'help_link' => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/cloudflare-cache-sync'
								)
							),
						],
					],
				],
			],
			'advanced'    => [
				[
					'title'       => esc_html__( 'Advanced Settings', 'perform' ),
					'description' => esc_html__( 'Settings for advanced configurations.', 'perform' ),
					'fields'      => [
						[
							'id'   => 'enable_admin_performance_monitor',
							'type' => 'toggle',
							'name' => esc_html__( 'Admin Performance Monitor', 'perform' ),
							'desc' => esc_html__( 'Record timing, memory use, and database query counts for sampled admin requests on this site.', 'perform' ),
						],
						[
							'id'   => 'enable_admin_asset_audit',
							'type' => 'toggle',
							'name' => esc_html__( 'Admin Asset Audit', 'perform' ),
							'desc' => esc_html__( 'Temporarily inventory script and style handles across sampled WordPress admin screens without disabling anything.', 'perform' ),
						],
						[
							'id'        => 'remove_data_on_uninstall',
							'type'      => 'toggle',
							'name'      => esc_html__( 'Remove Data on Uninstall', 'perform' ),
							'desc'      => esc_html__( 'Delete Perform settings and stored reports when you uninstall the plugin. Deactivating it does not delete them.', 'perform' ),
							'help_link' => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/clean-uninstall'
								)
							),
						],
					],
				],
			],
			'woocommerce' => [
				[
					'title'       => esc_html__( 'WooCommerce Settings', 'perform' ),
					'description' => esc_html__( 'Control WooCommerce scripts, styles, and widgets.', 'perform' ),
					'fields'      => [
						[
							'id'   => 'disable_woocommerce_assets',
							'type' => 'toggle',
							'name' => esc_html__( 'Unload store assets on other pages', 'perform' ),
							'desc' => esc_html__( 'Remove standard WooCommerce scripts and styles outside store, cart, checkout, and account pages. Leave this off if you use product blocks or shortcodes on other pages.', 'perform' ),
						],
						[
							'id'   => 'disable_woocommerce_cart_fragmentation',
							'type' => 'toggle',
							'name' => esc_html__( 'Limit cart fragment updates', 'perform' ),
							'desc' => esc_html__( 'Stop the cart fragments script outside the cart and checkout. Classic mini-carts may show an outdated total until the page reloads.', 'perform' ),
						],
						[
							'id'   => 'disable_woocommerce_status',
							'type' => 'toggle',
							'name' => esc_html__( 'Hide the WooCommerce status widget', 'perform' ),
							'desc' => esc_html__( 'Remove the store status panel from the WordPress dashboard.', 'perform' ),
						],
						[
							'id'   => 'disable_woocommerce_widgets',
							'type' => 'toggle',
							'name' => esc_html__( 'Disable classic WooCommerce widgets', 'perform' ),
							'desc' => esc_html__( 'Existing classic store widgets may disappear from sidebars and footers. This does not disable WooCommerce blocks.', 'perform' ),
						],
						[
							'id'                => 'enable_woocommerce_manager',
							'compatibilityOnly' => true,
							'type'              => 'toggle',
							'name'              => esc_html__( 'Enable WooCommerce Manager', 'perform' ),
							'desc'              => esc_html__( 'Saved for compatibility. This switch does not turn on WooCommerce optimizations.', 'perform' ),
							'help_link'         => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/woocommerce-manager'
								)
							),
						],
						[
							'id'                => 'woocommerce_cache',
							'compatibilityOnly' => true,
							'type'              => 'toggle',
							'name'              => esc_html__( 'Enable WooCommerce Cache', 'perform' ),
							'desc'              => esc_html__( 'Saved for compatibility. To manage page caching, use the Cache tab.', 'perform' ),
							'help_link'         => esc_url(
								add_query_arg(
									$utm_args,
									'https://performwp.com/docs/woocommerce-cache'
								)
							),
						],
					],
				],
			],
		];
	}

	/**
	 * Compress HTML.
	 *
	 * This function will be used to remove whitespaces around HTML tags.
	 *
	 * @param mixed $html HTML Content.
	 *
	 * @since  2.0.0
	 * @access public
	 *
	 * @return mixed
	 */
	public static function compress_html( $html ) {
		return trim( preg_replace( '/\>\s+\</m', '><', $html ) );
	}
}
