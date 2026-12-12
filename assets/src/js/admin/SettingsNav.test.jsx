import '@testing-library/jest-dom';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import SettingsNav from './SettingsNav';

const renderSettingsNav = () =>
	render(
		<SettingsNav
			tabs={ {
				general: 'General',
				inventory: 'Site Inventory',
				database: 'Database',
				'cache-stats': 'Cache Stats',
			} }
			fields={ {} }
			dashboard={ {} }
			diagnostics={ {
				summary: { ready: 1 },
				items: [
					{
						id: 'runtime-check',
						label: 'Runtime check',
						status: 'ready',
						message: 'Checked locally.',
					},
				],
			} }
		/>
	);

describe( 'SettingsNav', () => {
	it( 'accepts results after navigation and ignores an older response after another refresh', async () => {
		const originalFetch = global.fetch;
		const pending = [];
		global.fetch = jest.fn( () => new Promise( ( resolve ) => pending.push( resolve ) ) );
		const finish = ( index, count ) =>
			act( async () => {
				const audit = { status: 'ready', generatedAt: 1700000000, totals: { count, sizeBytes: 2048 } };
				pending[ index ]( { ok: true, json: async () => ( { success: true, data: { audit } } ) } );
			} );
		try {
			const view = render( <SettingsNav activeTab="database" /> );
			fireEvent.click( screen.getByRole( 'button', { name: 'Run audit' } ) );
			view.rerender( <SettingsNav activeTab="bloat" /> );
			await finish( 0, 41 );
			expect( screen.getByText( '41' ) ).toBeVisible();
			for ( let i = 0; i < 2; i++ ) {
				view.rerender( <SettingsNav activeTab="database" /> );
				fireEvent.click( screen.getByRole( 'button', { name: 'Refresh audit' } ) );
				view.rerender( <SettingsNav activeTab="bloat" /> );
			}
			await finish( 2, 43 );
			await finish( 1, 42 );
			expect( screen.getByText( '43' ) ).toBeVisible();
		} finally {
			global.fetch = originalFetch;
		}
	} );

	it( 'preserves a refreshed audit in Cleanup and on return to the report', async () => {
		const audit = { status: 'ready', generatedAt: 1700000000, totals: { count: 42, sizeBytes: 2048 } };
		const originalFetch = global.fetch;
		global.fetch = jest.fn().mockResolvedValue( {
			ok: true,
			json: async () => ( { success: true, data: { audit } } ),
		} );
		try {
			const view = render( <SettingsNav activeTab="database" /> );
			fireEvent.click( screen.getByRole( 'button', { name: 'Run audit' } ) );
			await screen.findByRole( 'button', { name: 'Refresh audit' } );
			view.rerender( <SettingsNav activeTab="bloat" /> );
			expect( screen.getByText( 'Database checked' ) ).toBeVisible();
			expect( screen.getByText( '42' ) ).toBeVisible();
			view.rerender( <SettingsNav activeTab="database" /> );
			expect( screen.getByRole( 'button', { name: 'Refresh audit' } ) ).toBeEnabled();
			expect( global.fetch ).toHaveBeenCalledTimes( 1 );
		} finally {
			global.fetch = originalFetch;
		}
	} );

	it( 'returns from the local site profile when Insights navigation is selected again', () => {
		const view = render(
			<SettingsNav
				tabs={ { inventory: 'Site Inventory' } }
				fields={ {} }
				activeTab="inventory"
				insightsNavigation={ 0 }
			/>
		);
		fireEvent.click( screen.getByRole( 'button', { name: 'Open site profile' } ) );
		expect( screen.getByRole( 'button', { name: 'Back to insights' } ) ).toBeInTheDocument();
		view.rerender(
			<SettingsNav
				tabs={ { inventory: 'Site Inventory' } }
				fields={ {} }
				activeTab="inventory"
				insightsNavigation={ 1 }
			/>
		);
		expect( screen.getByRole( 'heading', { name: 'Technical reports' } ) ).toBeInTheDocument();
	} );
	it( 'opens all diagnostic reports through the Insights workspace and selects a report', () => {
		renderSettingsNav();

		fireEvent.click( screen.getByRole( 'button', { name: 'View insights' } ) );
		const reports = screen.getByRole( 'heading', { name: 'Technical reports' } ).closest( 'section' );
		[
			'Site profile',
			'Database options',
			'Admin experience',
			'Admin assets',
			'Plugin signals',
			'Scheduled tasks',
			'Action queues',
		].forEach( ( title ) => {
			expect(
				within( reports ).getByRole( 'button', {
					name: new RegExp( `^${ title }` ),
				} )
			).toBeInTheDocument();
		} );

		fireEvent.click(
			within( reports ).getByRole( 'button', {
				name: /^Database options/,
			} )
		);
		expect( screen.getByRole( 'heading', { name: 'Autoloaded options audit' } ) ).toBeInTheDocument();
		fireEvent.click( screen.getByRole( 'button', { name: 'Back to insights' } ) );
		expect( screen.getByRole( 'heading', { name: 'Technical reports' } ) ).toBeInTheDocument();
	} );

	it( 'opens runtime diagnostics from a dashboard recommendation', () => {
		renderSettingsNav();

		fireEvent.click( screen.getByRole( 'button', { name: 'View runtime checks' } ) );
		const runtime = screen.getByText( 'Runtime cache and delivery checks' ).closest( 'details' );
		expect( runtime ).toHaveAttribute( 'open' );
		expect( within( runtime ).getByText( 'Runtime check' ) ).toBeInTheDocument();
	} );

	it( 'opens and leaves cache activity from a dashboard recommendation', () => {
		renderSettingsNav();

		fireEvent.click( screen.getByRole( 'button', { name: 'Review cache settings' } ) );
		fireEvent.click( screen.getByRole( 'button', { name: 'View cache activity' } ) );
		expect( screen.getByRole( 'heading', { name: 'Cache activity' } ) ).toBeInTheDocument();
		fireEvent.click( screen.getByRole( 'button', { name: 'Back to cache' } ) );
		expect( screen.getByRole( 'heading', { name: 'Page cache' } ) ).toBeInTheDocument();
	} );
} );
