<?php

use Perform\Modules\Basic\DisableEmoji;
use PHPUnit\Framework\TestCase;

final class Tests_Disable_Emoji extends TestCase {
	public function test_only_the_filtered_emoji_dns_hint_is_removed(): void {
		$module = new DisableEmoji();
		$url    = 'https://cdn.example.org/emoji/';
		$hints  = [ $url, [ 'href' => $url ], [ 'href' => 'https://cdn.example.org/fonts/' ] ];
		$before = $GLOBALS['perform_test_filters'] ?? [];
		try {
			$GLOBALS['perform_test_filters']['emoji_svg_url'] = false;
			$this->assertSame( $hints, $module->disable_emojis_from_dns_prefetch( $hints, 'dns-prefetch' ) );
			$GLOBALS['perform_test_filters']['emoji_svg_url'] = $url;
			$this->assertSame( $hints, $module->disable_emojis_from_dns_prefetch( $hints, 'preconnect' ) );
			$this->assertSame( [ 2 => $hints[2] ], $module->disable_emojis_from_dns_prefetch( $hints, 'dns-prefetch' ) );
		} finally {
			$GLOBALS['perform_test_filters'] = $before;
		}
	}
}
