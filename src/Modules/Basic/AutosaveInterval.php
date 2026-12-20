<?php
/**
 * Post editor autosave interval.
 *
 * @package Perform
 */

namespace Perform\Modules\Basic;

use Perform\Modules\AbstractModule;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class AutosaveInterval extends AbstractModule {
	protected static $option_key = 'autosave_interval';

	public function should_load(): bool {
		$value = $this->settings[ self::$option_key ] ?? '';
		return ! defined( 'AUTOSAVE_INTERVAL' ) && ( is_string( $value ) || is_int( $value ) )
			&& in_array( (string) $value, [ '120', '180', '240', '300' ], true );
	}

	public function register(): void {
		// WordPress supplies its default immediately after plugins_loaded. Respect site overrides.
		if ( $this->should_load() ) {
			define( 'AUTOSAVE_INTERVAL', (int) $this->settings[ self::$option_key ] );
		}
	}
}
