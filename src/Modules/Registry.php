<?php
/**
 * Module Registry
 *
 * Central source of truth for module class registration.
 *
 * @since 2.0.0
 */

namespace Perform\Modules;

// Bailout, if accessed directly.
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Registry {
	/**
	 * Get all module classes.
	 *
	 * @return array<int, string>
	 */
	public static function all() {
		return [
			Basic\DisableEmoji::class,
			Basic\DisableEmbeds::class,
			Basic\RemoveQueryStrings::class,
			Basic\DisableXmlrpc::class,
			Basic\RemoveJqueryMigrate::class,
			Basic\HideWpVersion::class,
			Basic\RemoveWlwmanifestLink::class,
			Basic\RemoveRsdLink::class,
			Basic\RemoveShortlink::class,
			Basic\DisableRssFeeds::class,
			Basic\DisableFeedLinks::class,
			Basic\DisableSelfPingbacks::class,
			Basic\RemoveRestApiLinks::class,
			Basic\DisableDashicons::class,
			Basic\DisablePasswordStrengthMeter::class,
			Basic\LimitPostRevisions::class,
			Basic\AutosaveInterval::class,
			Basic\DnsPrefetch::class,
			Basic\Preconnect::class,
			Basic\Heartbeat::class,
			Cache\PageCache::class,
			CDN\CDNManager::class,
			Assets\AssetsManager::class,
			SSL\SSLManager::class,
			WooCommerce\WooManager::class,
			MenuCache\MenuCache::class,
		];
	}
}
