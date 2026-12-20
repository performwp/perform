const { test, expect, request } = require( '@playwright/test' );
const { mkdir, readFile } = require( 'node:fs/promises' );

async function dismissPluginOnboarding( page ) {
	const skipButton = page.getByText( 'Skip', { exact: true } );
	if ( await skipButton.isVisible() ) {
		await skipButton.click();
		await page.waitForLoadState( 'domcontentloaded' );
		return true;
	}

	return false;
}

async function openAdminPage( page, path ) {
	await page.goto( path );
	if ( await dismissPluginOnboarding( page ) ) {
		await page.goto( path );
	}
}

const workspace = ( page, name ) =>
	page.getByRole( 'navigation', { name: 'Perform settings' } ).getByRole( 'link', { name, exact: true } );

const autosaveState = ( page ) => page.locator( '.perform-savebar__state' );

async function openSiteProfile( page ) {
	await openAdminPage( page, '/wp-admin/options-general.php?page=perform_settings&tab=inventory' );
	await workspace( page, 'Insights' ).waitFor();
	await page.getByRole( 'button', { name: 'Open site profile' } ).click();
	await expect( page.getByRole( 'button', { name: 'Back to insights' } ) ).toBeVisible();
}

async function login(
	page,
	username = process.env.WP_USERNAME || 'admin',
	password = process.env.WP_PASSWORD || 'password'
) {
	if ( 'admin' === username ) {
		await page.goto( '/wp-admin/' );
		if ( await page.locator( '#wpadminbar' ).isVisible() ) {
			await dismissPluginOnboarding( page );
			return;
		}
	}

	await page.goto( '/wp-login.php' );
	await page.locator( '#user_login' ).fill( username );
	await page.locator( '#user_pass' ).fill( password );
	await page.locator( '#wp-submit' ).click();
	await expect( page.locator( '#wpadminbar' ) ).toBeVisible();
	await dismissPluginOnboarding( page );
}

test( 'settings save, Assets Manager, and page cache smoke paths work', async ( { page, baseURL } ) => {
	await login( page );

	await openAdminPage( page, '/wp-admin/options-general.php?page=perform_settings' );
	await expect( page.locator( '#perform-settings-page' ) ).toBeVisible();
	await expect( workspace( page, 'Overview' ) ).toHaveAttribute( 'aria-current', 'page' );
	await expect( page.getByRole( 'heading', { name: 'How your site is doing' } ) ).toBeVisible();
	await expect( page.getByText( 'Core Web Vitals need a separate test' ) ).toBeVisible();
	await expect( page.getByText( /do not measure the speed visitors experience/ ) ).toBeVisible();
	await expect( page.getByRole( 'heading', { name: 'Runtime Diagnostics' } ) ).toHaveCount( 0 );
	await expect( autosaveState( page ) ).toHaveCount( 0 );
	await mkdir( 'test-results/proof', { recursive: true } );
	await page.screenshot( { path: 'test-results/proof/performance-health-dashboard-desktop.png', fullPage: true } );

	await workspace( page, 'Insights' ).click();
	await page.locator( '#perform-runtime-diagnostics > summary' ).click();
	await expect( page.getByRole( 'heading', { name: 'Runtime Diagnostics' } ) ).toBeVisible();
	await expect( autosaveState( page ) ).toHaveCount( 0 );

	await workspace( page, 'Settings' ).click();
	await expect( page.getByRole( 'heading', { name: 'Site behavior' } ) ).toBeVisible();
	await expect( page.getByRole( 'heading', { name: 'Runtime Diagnostics' } ) ).toHaveCount( 0 );
	await expect( autosaveState( page ) ).toHaveText( 'All changes saved' );
	await expect( page ).toHaveURL( /[?&]tab=general(?:&|$)/ );

	await workspace( page, 'Assets & CDN' ).click();
	await page.getByRole( 'checkbox', { name: 'Enable Assets Manager' } ).check();
	await page.getByRole( 'textbox', { name: 'Preconnect' } ).fill( `//ci-${ Date.now() }.example.com` );

	await workspace( page, 'Cache' ).click();
	await page.getByRole( 'checkbox', { name: 'Enable Full-Page Cache' } ).check();

	await expect( autosaveState( page ) ).toHaveText( 'All changes saved' );
	await expect( page ).toHaveURL( /[?&]tab=cache(?:&|$)/ );
	await page.reload();
	await expect( page.getByRole( 'combobox', { name: 'Cache lifetime' } ) ).toHaveValue( '3600' );
	await expect( page.getByRole( 'combobox', { name: 'Serve expired pages for' } ) ).toHaveValue( '21600' );
	await page.locator( '.perform-settings-group > summary' ).filter( { hasText: 'Performance thresholds' } ).click();
	await expect( page.getByRole( 'combobox', { name: 'Slow Request Threshold' } ) ).toHaveValue( '1200' );

	await page.goto( '/?perform' );
	await expect( page.locator( '#perform-assets-manager' ) ).toBeVisible();
	await expect( page.getByRole( 'heading', { name: 'Assets Manager' } ) ).toBeVisible();
	await expect( page.getByRole( 'button', { name: 'Reset' } ) ).toBeVisible();

	const anonymous = await request.newContext( {
		baseURL,
		extraHTTPHeaders: {
			Cookie: 'playground_auto_login_already_happened=1',
		},
	} );
	await anonymous.get( '/' );
	const cachedResponse = await anonymous.get( '/' );
	expect( cachedResponse.headers()[ 'x-perform-cache' ] ).toMatch( /HIT|STALE/ );
	for ( let attempt = 0; attempt < 2; attempt++ ) {
		const passwordResponse = await anonymous.get( '/', {
			headers: { Cookie: 'wp-postpass_fixture=fixture' },
		} );
		expect( passwordResponse.headers()[ 'x-perform-cache' ] || '' ).not.toMatch( /HIT|STALE/ );
		const commerceResponse = await anonymous.get( '/?wc-ajax=get_refreshed_fragments' );
		expect( commerceResponse.headers()[ 'x-perform-cache' ] || '' ).not.toMatch( /HIT|STALE/ );
	}
	await anonymous.dispose();
} );

test( 'settings rejects oversized bypass lists with a visible actionable error', async ( { page } ) => {
	await login( page );
	await openAdminPage( page, '/wp-admin/options-general.php?page=perform_settings&tab=cache' );

	const bypassPaths = Array.from( { length: 300 }, ( _, index ) => `/private-${ index + 1 }` ).join( '\n' );
	await page.locator( '.perform-settings-group > summary' ).filter( { hasText: 'Cache exclusions' } ).click();
	const textarea = page.getByRole( 'textbox', { name: 'Bypass Exact Paths' } );
	await textarea.fill( bypassPaths );

	await expect( page.getByRole( 'alert' ) ).toHaveText(
		'List settings are limited to 100 entries. Please reduce the list and try again.'
	);
	await expect( textarea ).toHaveValue( bypassPaths );
} );

test( 'settings field rows stack beneath their descriptions at narrow widths', async ( { page } ) => {
	await page.setViewportSize( { width: 390, height: 844 } );
	await login( page );
	await openAdminPage( page, '/wp-admin/options-general.php?page=perform_settings' );
	await expect( page.getByText( 'Core Web Vitals need a separate test' ) ).toBeVisible();
	await mkdir( 'test-results/proof', { recursive: true } );
	await page.screenshot( { path: 'test-results/proof/performance-health-dashboard-mobile.png', fullPage: true } );
	const dashboardHasHorizontalOverflow = await page.evaluate(
		() => document.documentElement.scrollWidth > document.documentElement.clientWidth
	);
	expect( dashboardHasHorizontalOverflow ).toBeFalsy();
	for ( const width of [ 320, 390, 768 ] ) {
		await page.setViewportSize( { width, height: 844 } );
		const layout = await page.evaluate( () => {
			const nav = document.querySelector( '.perform-workspace-nav' );
			const items = nav.querySelector( '.perform-workspace-nav__items' );
			const bounds = nav.getBoundingClientRect();
			return {
				viewportWidth: document.documentElement.clientWidth,
				documentWidth: document.documentElement.scrollWidth,
				left: bounds.left,
				right: bounds.right,
				scrollWidth: items.scrollWidth,
				clientWidth: items.clientWidth,
			};
		} );
		expect( layout.documentWidth ).toBeLessThanOrEqual( layout.viewportWidth + 1 );
		expect( layout.left ).toBeGreaterThanOrEqual( -1 );
		expect( layout.right ).toBeLessThanOrEqual( layout.viewportWidth + 1 );
		if ( width <= 390 ) {
			expect( layout.scrollWidth ).toBeGreaterThan( layout.clientWidth );
		}
		const finalTab = workspace( page, 'Settings' );
		await finalTab.scrollIntoViewIfNeeded();
		await expect( finalTab ).toBeInViewport();
	}
	await page.setViewportSize( { width: 390, height: 844 } );

	for ( const workspaceName of [ 'Settings', 'Cleanup', 'Assets & CDN', 'Cache' ] ) {
		await workspace( page, workspaceName ).click();
		const row = page.locator( '.perform-settings-field' ).first();
		await expect( row ).toBeVisible();
		const isStacked = await row.evaluate( ( element ) => {
			const copy = element.querySelector( '.perform-settings-field__copy' ).getBoundingClientRect();
			const control = element.querySelector( '.perform-settings-field__control' ).getBoundingClientRect();

			return control.top >= copy.bottom;
		} );
		expect( isStacked ).toBeTruthy();
	}
} );

test( 'Site Inventory refresh is private, bounded, and responsive', async ( { page } ) => {
	await login( page );
	await openSiteProfile( page );

	await expect( workspace( page, 'Insights' ) ).toHaveAttribute( 'aria-current', 'page' );
	await expect( page.getByText( 'Private and local' ) ).toBeVisible();
	await expect( page.getByText( /no post content, option values, private URLs/i ) ).toBeVisible();
	await expect( page.getByRole( 'heading', { name: 'System health' } ) ).toBeVisible();
	await expect( page.getByText( 'PHP version' ) ).toBeVisible();
	await expect( page.getByText( 'Persistent object cache' ) ).toBeVisible();
	await expect( page.getByText( /Paths, credentials, request data/ ) ).toBeVisible();
	await expect( page.getByRole( 'button', { name: /Generate inventory|Refresh inventory/ } ) ).toBeVisible();
	await page.getByRole( 'button', { name: /Generate inventory|Refresh inventory/ } ).click();
	await expect( page.getByRole( 'status' ) ).toContainText( 'Site inventory refreshed.' );
	await expect( page.getByRole( 'heading', { name: 'Environment' } ) ).toBeVisible();
	await expect( page.getByRole( 'heading', { name: 'Installed plugins' } ) ).toBeVisible();
	await expect( page.getByRole( 'heading', { name: 'Registered content types' } ) ).toBeVisible();
	await expect( page.getByText( 'Core Web Vitals field data' ) ).toBeVisible();
	await expect( page.getByText( 'Needs a separate test' ).last() ).toBeVisible();
	await expect( autosaveState( page ) ).toHaveCount( 0 );

	await mkdir( 'test-results/proof', { recursive: true } );
	await page.screenshot( { path: 'test-results/proof/site-inventory-desktop.png', fullPage: true } );

	await page.setViewportSize( { width: 390, height: 844 } );
	await expect( page.locator( '.perform-site-inventory__summary' ) ).toBeVisible();
	await page.screenshot( { path: 'test-results/proof/site-inventory-mobile.png', fullPage: true } );
	const types = page.getByRole( 'region', { name: 'Registered content types' } );
	await types.focus();
	await expect( types ).toBeFocused();
	await page.keyboard.press( 'ArrowRight' );
	await expect.poll( () => types.evaluate( ( element ) => element.scrollLeft ) ).toBeGreaterThan( 0 );
	await expect( types.getByRole( 'columnheader', { name: 'Likely owner' } ) ).toBeInViewport();
	await page.getByText( /View \d+ active and \d+ collected plugins/ ).click();
	await page.keyboard.press( 'Tab' );
	await expect( page.getByRole( 'region', { name: 'Installed plugins' } ) ).toBeFocused();
	const hasHorizontalOverflow = await page.evaluate(
		() => document.documentElement.scrollWidth > document.documentElement.clientWidth
	);
	expect( hasHorizontalOverflow ).toBeFalsy();
} );

test( 'Scheduled-task pressure is bounded, private, resettable, and responsive', async ( { page } ) => {
	await login( page );
	await openAdminPage( page, '/wp-admin/options-general.php?page=perform_settings&tab=scheduled-tasks' );

	await expect( workspace( page, 'Insights' ) ).toHaveAttribute( 'aria-current', 'page' );
	await expect( page.getByRole( 'button', { name: 'Back to insights' } ) ).toBeVisible();
	await expect( page.getByRole( 'heading', { name: 'Scheduled-task pressure' } ) ).toBeVisible();
	await expect( page.getByText( 'Read-only and bounded' ) ).toBeVisible();
	await expect( page.getByText( /excludes hook arguments, payloads, URLs, and user data/ ) ).toBeVisible();
	await page.getByRole( 'button', { name: /Run check|Refresh check/ } ).click();
	await expect( page.getByRole( 'status' ) ).toContainText( 'Scheduled-task diagnostic refreshed.' );
	await expect( page.getByText( 'Most frequent scheduled hooks' ) ).toBeVisible();
	await expect( page.getByText( /Frequency does not prove that a hook is harmful/ ) ).toBeVisible();
	await expect( autosaveState( page ) ).toHaveCount( 0 );

	await mkdir( 'test-results/proof', { recursive: true } );
	await page.screenshot( { path: 'test-results/proof/cron-pressure-desktop.png', fullPage: true } );
	await page.setViewportSize( { width: 390, height: 844 } );
	await page.screenshot( { path: 'test-results/proof/cron-pressure-mobile.png', fullPage: true } );
	const hasHorizontalOverflow = await page.evaluate(
		() => document.documentElement.scrollWidth > document.documentElement.clientWidth
	);
	expect( hasHorizontalOverflow ).toBeFalsy();

	page.once( 'dialog', ( dialog ) => dialog.accept() );
	await page.getByRole( 'button', { name: 'Clear snapshot' } ).click();
	await expect( page.getByRole( 'status' ) ).toContainText( 'Scheduled-task diagnostic cleared.' );
	await expect( page.getByRole( 'button', { name: 'Run check' } ) ).toBeVisible();
} );

test( 'Action Scheduler diagnostic handles an absent queue without mutation', async ( { page } ) => {
	await login( page );
	await openAdminPage( page, '/wp-admin/options-general.php?page=perform_settings&tab=action-scheduler' );

	await expect( workspace( page, 'Insights' ) ).toHaveAttribute( 'aria-current', 'page' );
	await expect( page.getByRole( 'button', { name: 'Back to insights' } ) ).toBeVisible();
	await expect( page.getByText( 'Read-only and private' ) ).toBeVisible();
	await expect( page.getByText( /never runs, cancels, or deletes queued work/ ) ).toBeVisible();
	await page.getByRole( 'button', { name: /Run check|Refresh check/ } ).click();
	await expect( page.getByRole( 'status' ) ).toContainText( 'Action Scheduler diagnostic refreshed.' );
	await expect( page.getByRole( 'heading', { name: 'Action Scheduler is not available' } ) ).toBeVisible();
	await expect( autosaveState( page ) ).toHaveCount( 0 );

	await mkdir( 'test-results/proof', { recursive: true } );
	await page.screenshot( { path: 'test-results/proof/action-scheduler-desktop.png', fullPage: true } );
	await page.setViewportSize( { width: 390, height: 844 } );
	await page.screenshot( { path: 'test-results/proof/action-scheduler-mobile.png', fullPage: true } );
	const hasHorizontalOverflow = await page.evaluate(
		() => document.documentElement.scrollWidth > document.documentElement.clientWidth
	);
	expect( hasHorizontalOverflow ).toBeFalsy();

	page.once( 'dialog', ( dialog ) => dialog.accept() );
	await page.getByRole( 'button', { name: 'Clear snapshot' } ).click();
	await expect( page.getByRole( 'status' ) ).toContainText( 'Action Scheduler diagnostic cleared.' );
} );

test( 'Admin Performance Monitor is opt-in, bounded, private, clearable, and responsive', async ( { page } ) => {
	await login( page );
	await openAdminPage( page, '/wp-admin/options-general.php?page=perform_settings&tab=advanced' );

	const monitorToggle = page.getByRole( 'checkbox', { name: 'Admin Performance Monitor' } );
	if ( ! ( await monitorToggle.isChecked() ) ) {
		await monitorToggle.check();
	}
	await expect( autosaveState( page ) ).toHaveText( 'All changes saved' );

	await page.goto( '/wp-admin/edit.php' );
	await openAdminPage( page, '/wp-admin/options-general.php?page=perform_settings&tab=admin-monitor' );
	await expect( workspace( page, 'Insights' ) ).toHaveAttribute( 'aria-current', 'page' );
	await expect( page.getByRole( 'button', { name: 'Back to insights' } ) ).toBeVisible();
	await expect( page.getByText( 'Aggregate-only and per site' ) ).toBeVisible();
	await expect( page.getByText( /does not store full URLs, query arguments, request payloads/ ) ).toBeVisible();
	await expect( page.getByText( 'edit-post' ) ).toBeVisible();
	await expect( autosaveState( page ) ).toHaveCount( 0 );

	await mkdir( 'test-results/proof', { recursive: true } );
	await page.screenshot( { path: 'test-results/proof/admin-performance-monitor-desktop.png', fullPage: true } );
	await page.setViewportSize( { width: 390, height: 844 } );
	await page.screenshot( { path: 'test-results/proof/admin-performance-monitor-mobile.png', fullPage: true } );
	const hasHorizontalOverflow = await page.evaluate(
		() => document.documentElement.scrollWidth > document.documentElement.clientWidth
	);
	expect( hasHorizontalOverflow ).toBeFalsy();

	page.once( 'dialog', ( dialog ) => dialog.accept() );
	await page.getByRole( 'button', { name: 'Clear collected data' } ).click();
	await expect( page.getByRole( 'status' ) ).toContainText( 'Admin performance data cleared.' );
	await expect( page.getByText( 'Collecting the first admin contexts' ) ).toBeVisible();

	await workspace( page, 'Settings' ).click();
	await page.getByRole( 'checkbox', { name: 'Admin Performance Monitor' } ).uncheck();
	await expect( autosaveState( page ) ).toHaveText( 'All changes saved' );
} );

test( 'Admin asset audit is opt-in, bounded, private, clearable, and responsive', async ( { page } ) => {
	await login( page );
	await openAdminPage( page, '/wp-admin/options-general.php?page=perform_settings&tab=advanced' );

	const auditToggle = page.getByRole( 'checkbox', { name: 'Admin Asset Audit' } );
	if ( ! ( await auditToggle.isChecked() ) ) {
		await auditToggle.check();
		await expect( autosaveState( page ) ).toHaveText( 'All changes saved' );
	}

	await page.goto( '/wp-admin/index.php' );
	await page.goto( '/wp-admin/edit.php' );
	await page.goto( '/wp-admin/plugins.php' );
	await openAdminPage( page, '/wp-admin/options-general.php?page=perform_settings&tab=admin-assets' );

	await expect( workspace( page, 'Insights' ) ).toHaveAttribute( 'aria-current', 'page' );
	await expect( page.getByRole( 'button', { name: 'Back to insights' } ) ).toBeVisible();
	await expect( page.getByText( 'Inventory only — nothing is disabled' ) ).toBeVisible();
	await expect( page.getByText( /URLs, query strings, nonces, and user data are not stored/ ) ).toBeVisible();
	await expect( page.getByText( 'Repeated across admin screens' ) ).toBeVisible();
	await expect( page.getByText( /not proof that an asset is unnecessary/ ) ).toBeVisible();
	await expect( autosaveState( page ) ).toHaveCount( 0 );

	await mkdir( 'test-results/proof', { recursive: true } );
	await page.screenshot( { path: 'test-results/proof/admin-asset-audit-desktop.png', fullPage: true } );
	await page.setViewportSize( { width: 390, height: 844 } );
	await page.screenshot( { path: 'test-results/proof/admin-asset-audit-mobile.png', fullPage: true } );
	const hasHorizontalOverflow = await page.evaluate(
		() => document.documentElement.scrollWidth > document.documentElement.clientWidth
	);
	expect( hasHorizontalOverflow ).toBeFalsy();

	page.once( 'dialog', ( dialog ) => dialog.accept() );
	await page.getByRole( 'button', { name: 'Clear audit' } ).click();
	await expect( page.getByRole( 'status' ) ).toContainText( 'Admin asset audit cleared.' );
	await expect( page.getByText( 'Visit a few admin screens' ) ).toBeVisible();

	await workspace( page, 'Settings' ).click();
	await page.getByRole( 'checkbox', { name: 'Admin Asset Audit' } ).uncheck();
	await expect( autosaveState( page ) ).toHaveText( 'All changes saved' );
} );

test( 'Plugin impact report separates measured local evidence from unavailable attribution', async ( { page } ) => {
	await login( page );
	await openAdminPage( page, '/wp-admin/options-general.php?page=perform_settings&tab=advanced' );
	const auditToggle = page.getByRole( 'checkbox', { name: 'Admin Asset Audit' } );
	if ( ! ( await auditToggle.isChecked() ) ) {
		await auditToggle.check();
		await expect( autosaveState( page ) ).toHaveText( 'All changes saved' );
	}

	await openAdminPage( page, '/wp-admin/options-general.php?page=perform_settings&tab=general' );
	await openAdminPage( page, '/wp-admin/options-general.php?page=perform_settings&tab=plugin-impact' );
	await expect( workspace( page, 'Insights' ) ).toHaveAttribute( 'aria-current', 'page' );
	await expect( page.getByRole( 'button', { name: 'Back to insights' } ) ).toBeVisible();
	await expect( page.getByText( 'Evidence, not a plugin ranking' ) ).toBeVisible();
	await expect( page.getByText( /does not measure a plugin’s query, callback, or memory costs/ ) ).toBeVisible();
	await expect( page.getByText( /Zero means not observed in this sample/ ) ).toBeVisible();
	await expect( page.getByText( 'Database query contribution by plugin' ) ).toBeVisible();
	await expect( page.getByText( 'Callback execution time by plugin' ) ).toBeVisible();
	await expect( autosaveState( page ) ).toHaveCount( 0 );

	await mkdir( 'test-results/proof', { recursive: true } );
	await page.screenshot( { path: 'test-results/proof/plugin-impact-desktop.png', fullPage: true } );
	await page.setViewportSize( { width: 390, height: 844 } );
	await page.screenshot( { path: 'test-results/proof/plugin-impact-mobile.png', fullPage: true } );
	const hasHorizontalOverflow = await page.evaluate(
		() => document.documentElement.scrollWidth > document.documentElement.clientWidth
	);
	expect( hasHorizontalOverflow ).toBeFalsy();

	await workspace( page, 'Settings' ).click();
	await page.getByRole( 'checkbox', { name: 'Admin Asset Audit' } ).uncheck();
	await expect( autosaveState( page ) ).toHaveText( 'All changes saved' );
} );

test( 'Classic menu cache stays functional across unrelated query variables', async ( { page } ) => {
	await login( page );
	await openAdminPage( page, '/wp-admin/options-general.php?page=perform_settings&tab=general' );
	const menuCacheToggle = page.getByRole( 'checkbox', { name: 'Enable Menu Cache' } );
	if ( ! ( await menuCacheToggle.isChecked() ) ) {
		await menuCacheToggle.check();
		await expect( autosaveState( page ) ).toHaveText( 'All changes saved' );
	}

	await page.context().clearCookies( { name: /^wordpress_/ } );
	await page.goto( '/?unrelated=first' );
	await expect( page.locator( '#perform-test-navigation' ).getByRole( 'link', { name: 'Home' } ) ).toBeVisible();
	const firstMarkup = await page.locator( '#perform-test-navigation' ).innerHTML();
	await page.goto( '/?unrelated=second' );
	await expect( page.locator( '#perform-test-navigation' ).getByRole( 'link', { name: 'Home' } ) ).toBeVisible();
	expect( await page.locator( '#perform-test-navigation' ).innerHTML() ).toBe( firstMarkup );
} );

test( 'Cache Stats report preserves legacy routing, actions, and keyboard access', async ( { page } ) => {
	await login( page );

	await openAdminPage( page, '/wp-admin/options-general.php?page=perform_settings' );
	const cacheWorkspace = workspace( page, 'Cache' );
	await workspace( page, 'Overview' ).focus();
	await page.keyboard.press( 'Tab' );
	await expect( cacheWorkspace ).toBeFocused();
	await expect( cacheWorkspace ).toHaveCSS( 'outline-style', 'solid' );
	await page.keyboard.press( 'Enter' );
	await expect( cacheWorkspace ).toHaveAttribute( 'aria-current', 'page' );
	const activityButton = page.getByRole( 'button', { name: 'View cache activity' } );
	await activityButton.focus();
	await expect( activityButton ).toBeFocused();
	await page.keyboard.press( 'Enter' );
	await expect( page.getByRole( 'button', { name: 'Back to cache' } ) ).toBeVisible();
	await expect( page ).toHaveURL( /[?&]tab=cache-stats(?:&|$)/ );
	await expect( page.getByRole( 'heading', { name: 'Cache activity' } ) ).toBeVisible();
	await expect( page.getByRole( 'heading', { name: 'Perform Cache Observability' } ) ).toBeVisible();
	await expect( page.getByRole( 'button', { name: 'Purge Site Page Cache' } ) ).toBeVisible();
	await expect( page.getByRole( 'button', { name: 'Export CSV' } ) ).toBeVisible();
	await expect( page.getByRole( 'button', { name: 'Clear activity' } ) ).toBeVisible();
	await expect( autosaveState( page ) ).toHaveCount( 0 );

	const downloadPromise = page.waitForEvent( 'download' );
	await page.getByRole( 'button', { name: 'Export CSV' } ).click();
	const download = await downloadPromise;
	expect( download.suggestedFilename() ).toMatch( /^perform-cache-activity-\d{4}-\d{2}-\d{2}\.csv$/ );
	const csv = await readFile( await download.path(), 'utf8' );
	expect( csv ).toContain( 'Metric,Item,Value' );
	const hits = csv.match( /^Hits,,(\d+)$/m );
	expect( hits ).not.toBeNull();
	expect( Number( hits[ 1 ] ) ).toBeGreaterThanOrEqual( 120 );
	expect( csv ).toContain( '"Top Misses",/sample-page/,3' );
	await expect( page.getByRole( 'status' ) ).toContainText( 'Cache activity exported.' );

	await page.route( '**/wp-admin/admin-post.php', async ( route ) => {
		if ( route.request().postData()?.includes( 'action=perform_clear_cache_activity' ) ) {
			await route.fulfill( {
				status: 500,
				contentType: 'text/html',
				body: '<h1>Temporary upstream error</h1>',
			} );
			return;
		}

		await route.continue();
	} );
	page.once( 'dialog', ( dialog ) => dialog.accept() );
	await page.getByRole( 'button', { name: 'Clear activity' } ).click();
	await expect( page.getByRole( 'alert' ) ).toContainText( 'Cache activity could not be cleared.' );
	await expect( page.getByRole( 'button', { name: 'Export CSV' } ) ).toBeEnabled();
	await expect( page.getByRole( 'button', { name: 'Clear activity' } ) ).toBeEnabled();
	await page.unroute( '**/wp-admin/admin-post.php' );

	await openAdminPage(
		page,
		'/wp-admin/options-general.php?page=perform_cache_observability&redirect_to=https%3A%2F%2Fattacker.example.com'
	);
	await expect( page ).toHaveURL( /options-general\.php\?page=perform_settings&tab=cache-stats$/ );
	await expect( page.getByRole( 'heading', { name: 'Perform Cache Observability' } ) ).toBeVisible();

	await openAdminPage(
		page,
		'/wp-admin/options-general.php?page=perform_cache_stats&redirect_to=https%3A%2F%2Fattacker.example.com'
	);
	await expect( page ).toHaveURL( /options-general\.php\?page=perform_settings&tab=cache-stats$/ );

	await page.getByRole( 'button', { name: 'Purge Site Page Cache' } ).click();
	await expect( page ).toHaveURL( /page=perform_settings&tab=cache-stats&perform_cache_purged=1/ );
	await expect( page.getByText( 'The local page-cache generation has been invalidated.' ) ).toBeVisible();

	page.once( 'dialog', ( dialog ) => dialog.accept() );
	await page.getByRole( 'button', { name: 'Clear activity' } ).click();
	await expect( page ).toHaveURL( /perform_cache_activity_cleared=1/ );
	await expect( page.getByText( 'Cache activity cleared.' ) ).toBeVisible();
} );

test( 'lower-privilege users cannot access the legacy or canonical Cache Stats routes', async ( { page } ) => {
	await login( page );
	await page.context().clearCookies( { name: /^wordpress_/ } );
	await login( page, 'perform-editor', 'password' );

	const legacyResponse = await page.goto( '/wp-admin/options-general.php?page=perform_cache_observability' );
	expect( legacyResponse.status() ).not.toBe( 302 );
	await expect( page ).toHaveURL( /page=perform_cache_observability$/ );
	await expect( page.getByText( 'Sorry, you are not allowed to access this page.' ) ).toBeVisible();
	await expect( page.getByText( 'Perform Cache Observability' ) ).toHaveCount( 0 );

	const canonicalResponse = await page.goto( '/wp-admin/options-general.php?page=perform_settings&tab=cache-stats' );
	expect( canonicalResponse.status() ).not.toBe( 302 );
	await expect( page ).toHaveURL( /page=perform_settings&tab=cache-stats$/ );
	await expect( page.getByText( 'Sorry, you are not allowed to access this page.' ) ).toBeVisible();
	await expect( workspace( page, 'Cache' ) ).toHaveCount( 0 );

	const protectedActions = [
		[ 'perform_purge_page_cache', 'You are not allowed to purge the page cache.' ],
		[ 'perform_export_cache_activity', 'You are not allowed to export cache activity.' ],
		[ 'perform_clear_cache_activity', 'You are not allowed to clear cache activity.' ],
		[ 'perform_retry_cloudflare_cleanup', 'You are not allowed to retry Cloudflare cleanup.' ],
		[ 'perform_acknowledge_cloudflare_residual', 'You are not allowed to acknowledge Cloudflare cleanup.' ],
	];

	for ( const [ action, denialMessage ] of protectedActions ) {
		const response = await page.request.post( '/wp-admin/admin-post.php', {
			form: {
				action,
				_wpnonce: 'invalid-for-editor-capability-check',
			},
		} );
		expect( response.status() ).not.toBe( 302 );
		expect( await response.text() ).toContain( denialMessage );
	}

	const adminMonitorResponse = await page.request.post( '/wp-admin/admin-ajax.php', {
		form: {
			action: 'perform_clear_admin_performance_monitor',
			nonce: 'invalid-for-editor-capability-check',
		},
	} );
	expect( adminMonitorResponse.status() ).toBe( 403 );
	expect( await adminMonitorResponse.json() ).toMatchObject( { success: false } );

	const cronAuditResponse = await page.request.post( '/wp-admin/admin-ajax.php', {
		form: {
			action: 'perform_refresh_cron_pressure_audit',
			nonce: 'invalid-for-editor-capability-check',
		},
	} );
	expect( cronAuditResponse.status() ).toBe( 403 );
	expect( await cronAuditResponse.json() ).toMatchObject( { success: false } );

	const actionSchedulerResponse = await page.request.post( '/wp-admin/admin-ajax.php', {
		form: {
			action: 'perform_refresh_action_scheduler_audit',
			nonce: 'invalid-for-editor-capability-check',
		},
	} );
	expect( actionSchedulerResponse.status() ).toBe( 403 );
	expect( await actionSchedulerResponse.json() ).toMatchObject( { success: false } );

	const adminAssetResponse = await page.request.post( '/wp-admin/admin-ajax.php', {
		form: {
			action: 'perform_clear_admin_asset_audit',
			nonce: 'invalid-for-editor-capability-check',
		},
	} );
	expect( adminAssetResponse.status() ).toBe( 403 );
	expect( await adminAssetResponse.json() ).toMatchObject( { success: false } );
} );
test( 'workspace navigation retains keyboard focus across navigation', async ( { page } ) => {
	await login( page );
	await openAdminPage( page, '/wp-admin/options-general.php?page=perform_settings&tab=general' );
	const navigation = page.getByRole( 'navigation', { name: 'Perform settings' } );
	const cache = navigation.getByRole( 'link', { name: 'Cache', exact: true } );
	await cache.focus();
	await page.keyboard.press( 'Enter' );
	await expect( cache ).toBeFocused();
	await expect( cache ).toHaveAttribute( 'aria-current', 'page' );
	await page.keyboard.press( 'Tab' );
	await expect( navigation.getByRole( 'link', { name: 'Assets & CDN', exact: true } ) ).toBeFocused();
} );

test( 'Database report stays within a 320px viewport and its table scrolls by keyboard', async ( { page } ) => {
	await page.setViewportSize( { width: 320, height: 900 } );
	await login( page );
	await openAdminPage( page, '/wp-admin/options-general.php?page=perform_settings&tab=database' );
	await page.getByRole( 'button', { name: /Run audit|Refresh audit/ } ).click();
	await expect( page.getByText( 'Database audit refreshed.', { exact: true } ) ).toBeVisible();
	const tableRegion = page.getByRole( 'region', { name: 'Option autoload settings' } );
	await expect( tableRegion ).toBeVisible();
	await expect( page.locator( '.perform-database-audit table' ) ).toHaveCount( 1 );
	await expect( tableRegion.getByRole( 'columnheader', { name: 'Actions', exact: true } ) ).toBeVisible();
	const bounds = await page.evaluate( () => ( {
		viewport: document.documentElement.clientWidth,
		document: document.documentElement.scrollWidth,
		table: document.querySelector( '.perform-autoload-manager table' ).getBoundingClientRect().width,
	} ) );
	expect( bounds.document ).toBeLessThanOrEqual( bounds.viewport );
	expect( bounds.table ).toBeGreaterThanOrEqual( 560 );
	await tableRegion.focus();
	await page.keyboard.press( 'ArrowRight' );
	await expect.poll( () => tableRegion.evaluate( ( element ) => element.scrollLeft ) ).toBeGreaterThan( 0 );
} );

test( 'settings retain edits during pending saves, success notices, and interrupted retries', async ( {
	page,
} ) => {
	await login( page );
	await openAdminPage( page, '/wp-admin/options-general.php?page=perform_settings&tab=assets' );
	const preconnect = page.getByRole( 'textbox', { name: 'Preconnect' } );
	const submitted = `//submitted-${ Date.now() }.example.test`;
	const later = `//later-${ Date.now() }.example.test`;
	let releaseRequest;
	const pending = new Promise( ( resolve ) => {
		releaseRequest = resolve;
	} );
	let requestStarted;
	const started = new Promise( ( resolve ) => {
		requestStarted = resolve;
	} );
	await page.route( '**/admin-ajax.php', async ( route ) => {
		if ( route.request().postData()?.includes( 'action=perform_save_settings' ) ) {
			requestStarted();
			await pending;
		}
		await route.continue();
	} );
	await preconnect.fill( submitted );
	await started;
	await preconnect.fill( later );
	releaseRequest();
	await expect( autosaveState( page ) ).toHaveText( 'All changes saved' );
	await page.unroute( '**/admin-ajax.php' );
	await page.route( '**/admin-ajax.php', async ( route ) => {
		if ( ! route.request().postData()?.includes( 'action=perform_save_settings' ) ) {
			await route.continue();
			return;
		}
		const result = await route.fetch();
		expect( await result.json() ).toMatchObject( { success: true } );
		await route.abort( 'failed' );
	} );
	await preconnect.fill( `${ later }\n//notice.example.test` );
	await expect( page.getByRole( 'alert' ) ).toContainText( 'may have succeeded' );
	await preconnect.fill( later );
	await expect( autosaveState( page ) ).toHaveText( 'Save not confirmed' );
	await page.unroute( '**/admin-ajax.php' );
	await page.getByRole( 'button', { name: 'Retry save' } ).click();
	await expect( autosaveState( page ) ).toHaveText( 'All changes saved' );
	await page.reload();
	await expect( preconnect ).toHaveValue( later );
} );

test( 'outline icons retain their strokes across settings and diagnostic screens', async ( { page } ) => {
	test.setTimeout( 120000 );
	await login( page );
	const tabs = [
		'dashboard', 'general', 'bloat', 'assets', 'cdn', 'cache', 'advanced',
		'inventory', 'database', 'admin-monitor', 'admin-assets', 'plugin-impact',
		'scheduled-tasks', 'action-scheduler', 'cache-stats',
	];

	for ( const width of [ 1440, 390 ] ) {
		await page.setViewportSize( { width, height: 900 } );
		for ( const tab of tabs ) {
			await openAdminPage( page, `/wp-admin/options-general.php?page=perform_settings&tab=${ tab }` );
			const icons = page.locator( '.perform-settings-page .perform-ui-icon' );
			await expect( icons.first() ).toBeVisible();
			const invalidIcons = await icons.evaluateAll( ( elements ) => elements.filter( ( icon ) => {
				const style = getComputedStyle( icon );
				return style.fill !== 'none' || style.stroke !== style.color;
			} ).map( ( icon ) => icon.outerHTML ) );
			expect( invalidIcons, `${ tab } at ${ width }px must retain outline SVG paint` ).toEqual( [] );
			if ( 'dashboard' === tab ) {
				const metrics = page.locator( '.perform-metric' );
				await expect( metrics ).toHaveCount( 4 );
				const misaligned = await metrics.evaluateAll( ( rows ) => rows.filter( ( row ) => {
					const [ icon, text ] = Array.from( row.children, ( child ) => child.getBoundingClientRect() );
					return Math.abs( icon.top + icon.height / 2 - ( text.top + text.height / 2 ) ) > 1;
				} ).length );
				expect( misaligned, `Dashboard icon and copy centers at ${ width }px` ).toBe( 0 );
			}
		}
	}

	await page.emulateMedia( { forcedColors: 'active' } );
	await expect( page.locator( '.perform-settings-header .perform-ui-icon' ) ).toHaveCSS( 'fill', 'none' );
} );

test( 'workspace icon rows stay beside their labels without overflowing the page', async ( { page } ) => {
	await login( page );
	await openAdminPage( page, '/wp-admin/options-general.php?page=perform_settings' );
	const rowSelector = [
		// A strip may be text-only. If one metric has a badge, all siblings must align.
		'.perform-metric-strip:has(.perform-icon-badge) > .perform-metric',
		'.perform-settings-group__summary-copy', '.perform-health-row',
		'.perform-insight-status-row', '.perform-report-link', '.perform-insight-health__summary',
	].join( ', ' );
	for ( const width of [ 320, 768, 1440 ] ) {
		await page.setViewportSize( { width, height: 900 } );
		for ( const name of [ 'Overview', 'Cache', 'Assets & CDN', 'Cleanup', 'Insights', 'Settings' ] ) {
			await workspace( page, name ).click();
			await expect( workspace( page, name ) ).toHaveAttribute( 'aria-current', 'page' );
			const rows = page.locator( rowSelector );
			await expect( rows.first() ).toBeVisible();
			const failures = await rows.evaluateAll( ( elements ) => elements.flatMap( ( row ) => {
				const badge = row.querySelector( ':scope > .perform-icon-badge' );
				if ( ! badge ) {
					return [ 'Missing icon: ' + row.textContent ];
				}
				const icon = badge.getBoundingClientRect();
				const text = badge.nextElementSibling.getBoundingClientRect();
				const aligned = Math.abs( icon.top + icon.height / 2 - text.top - text.height / 2 ) <= 1;
				const separated = icon.right <= text.left || text.right <= icon.left;
				return aligned && separated ? [] : [ row.textContent ];
			} ) );
			expect( failures, name + ' at ' + width ).toEqual( [] );
			expect( await page.evaluate( () => document.documentElement.scrollWidth - document.documentElement.clientWidth ) ).toBeLessThanOrEqual( 1 );
		}
	}
} );
