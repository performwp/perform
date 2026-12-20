<?php
/**
 * WordPress cron lifecycle for cache warmup.
 *
 * @package Perform
 */

namespace Perform\Modules\Cache;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class PreloadScheduler {
	public const BATCH          = 'perform_cache_preload_event';
	public const CONTINUE_BATCH = 'perform_cache_preload_continue_event';
	public const SEED           = 'perform_cache_sitemap_seed_event';

	public static function sync( bool $enabled ): void {
		if ( ! $enabled ) {
			self::clear();
			return;
		}
		if ( ! wp_next_scheduled( self::BATCH ) ) {
			wp_schedule_event( time() + 60, 'perform_cache_every_5_minutes', self::BATCH );
		}
		if ( ! wp_next_scheduled( self::SEED ) ) {
			wp_schedule_event( time() + 180, 'daily', self::SEED );
		}
	}

	public static function clear(): void {
		foreach ( [ self::BATCH, self::CONTINUE_BATCH, self::SEED ] as $hook ) {
			if ( wp_next_scheduled( $hook ) ) {
				wp_clear_scheduled_hook( $hook );
			}
		}
	}

	public static function wake(): void {
		// WordPress deduplicates single events against nearby recurring events with the same hook and arguments.
		if ( ! wp_next_scheduled( self::CONTINUE_BATCH ) ) {
			wp_schedule_single_event( time() + 30, self::CONTINUE_BATCH );
		}
	}
}
