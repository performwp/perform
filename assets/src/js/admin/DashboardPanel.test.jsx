import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import DashboardPanel, { buildHealthCards } from './DashboardPanel';

const dashboard = {
	links: {
		docs: 'https://performwp.com/docs/',
		support: 'https://wordpress.org/support/plugin/perform/',
	},
	cache: { hasStats: false },
	assetsManager: {},
	server: {
		opcache: { state: 'not-available', enabled: null },
		compression: { state: 'needs-separate-test', phpEnabled: false },
	},
};

const diagnostics = {
	summary: { ready: 5, warning: 1, 'needs-attention': 0 },
	items: [
		{
			id: 'dynamic-cache-exclusions',
			status: 'warning',
			label: 'Dynamic request exclusions',
		},
	],
};

const readyInventory = {
	status: 'ready',
	plugins: { activeCount: 3 },
	postTypes: { totalCount: 8 },
	perform: { items: [ { id: 'enable_page_cache' }, { id: 'enable_cdn' } ] },
	patterns: { store: false },
};

describe( 'DashboardPanel', () => {
	it( 'uses confirmed cache settings ahead of stale or missing inventory', () => {
		const current = ( pageCacheEnabled, siteInventory ) =>
			buildHealthCards( { dashboard: { ...dashboard, pageCacheEnabled }, siteInventory } ).find(
				( card ) => card.id === 'cache'
			);
		expect( current( false, readyInventory ).description ).toMatch( /Page cache is disabled/ );
		expect( current( true, {} ).description ).toMatch( /Page cache is enabled/ );
	} );

	it( 'fails closed when local evidence is unavailable', () => {
		const cards = buildHealthCards( {
			dashboard,
			diagnostics: {},
			databaseAudit: { status: 'not-run' },
			siteInventory: { status: 'not-run' },
		} );

		expect( cards.find( ( card ) => 'inventory' === card.id ).status ).toBe( 'not-measured' );
		expect( cards.find( ( card ) => 'database' === card.id ).status ).toBe( 'not-measured' );
		expect( cards.find( ( card ) => 'runtime' === card.id ).status ).toBe( 'not-measured' );
		expect( cards.find( ( card ) => 'server' === card.id ).status ).toBe( 'not-measured' );
		expect( cards.find( ( card ) => 'cache' === card.id ).description ).toMatch( /Generate a site profile/ );
	} );

	it( 'does not treat old cache activity as evidence that disabled caching is ready', () => {
		const cards = buildHealthCards( {
			dashboard: { ...dashboard, cache: { hasStats: true, hitRatio: 90 } },
			diagnostics,
			databaseAudit: { status: 'not-run' },
			siteInventory: { ...readyInventory, perform: { items: [] }, patterns: { store: true } },
		} );

		expect( cards.find( ( card ) => 'cache' === card.id ) ).toMatchObject( {
			status: 'not-measured',
			description: expect.stringMatching( /Page cache is disabled/ ),
		} );
		expect( cards.find( ( card ) => 'store' === card.id ).description ).toMatch( /before enabling page cache/ );
	} );

	it( 'does not claim unmeasured checks are ready', () => {
		render(
			<DashboardPanel dashboard={ dashboard } diagnostics={ {} } databaseAudit={ {} } siteInventory={ {} } />
		);

		expect( screen.getByText( 'More evidence needed' ) ).toBeVisible();
		expect( screen.queryByText( 'Local checks ready' ) ).not.toBeInTheDocument();
	} );

	it( 'does not treat an incomplete diagnostics summary as ready', () => {
		const cards = buildHealthCards( {
			dashboard,
			diagnostics: { items: [ { id: 'page-cache-storage', status: 'warning' } ] },
			databaseAudit: {},
			siteInventory: {},
		} );

		expect( cards.find( ( card ) => 'runtime' === card.id ).status ).toBe( 'not-measured' );
	} );

	it( 'uses measured local evidence for status and avoids an invented score', () => {
		const { container } = render(
			<DashboardPanel
				dashboard={ dashboard }
				diagnostics={ diagnostics }
				databaseAudit={ {
					status: 'ready',
					totals: { sizeBytes: 900000 },
					thresholdBytes: 800000,
					objectCache: { persistent: false },
				} }
				siteInventory={ readyInventory }
			/>
		);

		expect( screen.queryByText( 'What this build includes' ) ).not.toBeInTheDocument();
		expect( container.querySelector( '.perform-release-notes' ) ).toBeNull();
		expect( screen.getByText( /3 active plugins, 8 content types, and 2 Perform modules/ ) ).toBeInTheDocument();
		expect( screen.getByText( 'Core Web Vitals need a separate test' ) ).toBeInTheDocument();
		expect( screen.getByText( /do not measure the speed visitors experience/i ) ).toBeInTheDocument();
		expect( screen.getByText( /Response compression: needs a separate response test/ ) ).toBeInTheDocument();
		const decorativeIcons = container.querySelectorAll(
			'.perform-icon-badge[aria-hidden="true"] svg, svg[aria-hidden="true"]'
		);
		expect( decorativeIcons.length ).toBeGreaterThan( 8 );
		decorativeIcons.forEach( ( icon ) => {
			expect( icon.closest( '[aria-hidden="true"]' ) ).not.toBeNull();
		} );
	} );

	it( 'shows store-safety guidance only when a store pattern is measured', () => {
		const absent = buildHealthCards( {
			dashboard,
			diagnostics,
			databaseAudit: { status: 'not-run' },
			siteInventory: readyInventory,
		} );
		const present = buildHealthCards( {
			dashboard,
			diagnostics,
			databaseAudit: { status: 'not-run' },
			siteInventory: { ...readyInventory, patterns: { store: true } },
		} );

		expect( absent.find( ( card ) => 'store' === card.id ) ).toBeUndefined();
		expect( present.find( ( card ) => 'store' === card.id ).status ).toBe( 'review' );
	} );

	it( 'routes internal recommendations without making an automatic request', () => {
		const onNavigate = jest.fn();
		render(
			<DashboardPanel
				dashboard={ dashboard }
				diagnostics={ diagnostics }
				databaseAudit={ { status: 'not-run' } }
				siteInventory={ { status: 'not-run' } }
				onNavigate={ onNavigate }
			/>
		);

		fireEvent.click( screen.getByRole( 'button', { name: 'Find site profile in Insights' } ) );
		expect( onNavigate ).toHaveBeenCalledWith( 'inventory' );
	} );

	it( 'routes runtime and server evidence to the runtime diagnostics view', () => {
		const onNavigate = jest.fn();
		render(
			<DashboardPanel
				dashboard={ dashboard }
				diagnostics={ diagnostics }
				databaseAudit={ { status: 'ready', totals: { sizeBytes: 1000 }, objectCache: {} } }
				siteInventory={ readyInventory }
				onNavigate={ onNavigate }
			/>
		);

		fireEvent.click( screen.getByRole( 'button', { name: 'View runtime checks' } ) );
		fireEvent.click( screen.getByRole( 'button', { name: 'Review server evidence' } ) );

		expect( onNavigate ).toHaveBeenNthCalledWith( 1, 'diagnostics' );
		expect( onNavigate ).toHaveBeenNthCalledWith( 2, 'diagnostics' );
	} );
} );
