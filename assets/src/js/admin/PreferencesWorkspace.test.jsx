import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import PreferencesWorkspace from './PreferencesWorkspace';

const commerceSections = [
	{
		fields: [
			{
				id: 'enable_woocommerce_manager',
				type: 'toggle',
				name: 'Enable WooCommerce Manager',
				compatibilityOnly: true,
				desc: 'Manage store performance settings.',
			},
			{ id: 'disable_woocommerce_status', type: 'toggle', name: 'Hide the WooCommerce status widget' },
		],
	},
];

const renderWorkspace = ( commerceAvailable ) =>
	render(
		<PreferencesWorkspace
			commerceSections={ commerceSections }
			commerceAvailable={ commerceAvailable }
			fieldValues={ {} }
			onFieldChange={ jest.fn() }
		/>
	);

describe( 'PreferencesWorkspace', () => {
	it( 'hides WooCommerce controls when WooCommerce is inactive', () => {
		renderWorkspace( false );

		expect( screen.queryByText( 'Commerce' ) ).not.toBeInTheDocument();
		expect( screen.queryByText( 'Hide the WooCommerce status widget' ) ).not.toBeInTheDocument();
		expect( screen.queryByText( 'Enable WooCommerce Manager' ) ).not.toBeInTheDocument();
	} );

	it( 'shows WooCommerce controls when WooCommerce is active', () => {
		renderWorkspace( true );

		expect( screen.getByText( 'Commerce' ) ).toBeVisible();
		fireEvent.click( screen.getByText( 'Commerce' ) );
		expect( screen.getByRole( 'checkbox', { name: 'Hide the WooCommerce status widget' } ) ).toBeEnabled();
		expect( screen.queryByText( 'Enable WooCommerce Manager' ) ).not.toBeInTheDocument();
	} );
} );
