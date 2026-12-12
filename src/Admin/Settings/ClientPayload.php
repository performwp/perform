<?php
/**
 * Perform - Admin Settings Client Payload.
 *
 * @package Perform
 * @subpackage Admin/Settings
 */

namespace Perform\Admin\Settings;

use Perform\Includes\Helpers;

// Bailout, if accessed directly.
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class ClientPayload {
	/**
	 * Placeholder used in UI payload for secret values.
	 */
	const MASKED_SECRET = '__PERFORM_MASKED_SECRET__';

	/**
	 * Settings keys that should not expose raw values to browser payloads.
	 *
	 * @return array<int, string>
	 */
	public static function get_sensitive_keys() {
		return [
			'cloudflare_api_token',
		];
	}

	/**
	 * Sanitize stored settings before localizing to JS.
	 *
	 * @param array<string, mixed>      $settings Stored settings.
	 * @param array<string, mixed>|null $fields   Optional grouped settings schema.
	 * @return array<string, mixed>
	 */
	public static function sanitize_for_client( array $settings, ?array $fields = null ) {
		$index = Helpers::index_settings_fields( $fields ?? Helpers::get_settings_fields() );
		// Extension and legacy values stay in storage, not in the settings page source.
		$payload = array_intersect_key( $settings, $index );
		foreach ( $payload as $key => $value ) {
			if ( in_array( $key, self::get_sensitive_keys(), true ) ) {
				$payload[ $key ] = is_scalar( $value ) && '' !== trim( (string) $value ) ? self::MASKED_SECRET : '';
			} elseif ( 'textarea' === $index[ $key ]['type'] ) {
				$payload[ $key ] = self::textarea_value( $value );
			} elseif ( ! is_scalar( $value ) ) {
				$payload[ $key ] = '';
			}
		}
		return $payload;
	}

	/**
	 * Use the same multiline representation when rendering and comparing legacy lists.
	 *
	 * @param mixed $value Stored textarea or list.
	 */
	public static function textarea_value( $value ): string {
		if ( ! is_array( $value ) ) {
			return is_scalar( $value ) ? (string) $value : '';
		}

		$lines = [];
		foreach ( $value as $line ) {
			if ( is_scalar( $line ) && '' !== (string) $line ) {
				$lines[] = (string) $line;
			}
		}
		return implode( "\n", $lines );
	}

	/**
	 * Check whether a value is the masked placeholder.
	 *
	 * @param mixed $value Value from request.
	 *
	 * @return bool
	 */
	public static function is_masked_secret( $value ) {
		return is_scalar( $value ) && self::MASKED_SECRET === (string) $value;
	}
}
