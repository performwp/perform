import { buildInitialFieldValues, normalizeFieldValue } from './fieldValues';

describe( 'settings field values', () => {
	it( 'preserves explicit WordPress defaults even when numeric option keys sort first', () => {
		const fields = {
			cleanup: [
				{
					fields: [
						{ id: 'heartbeat_frequency', type: 'select', options: { '': 'Default', 30: '30 seconds' } },
						{ id: 'limit_post_revisions', type: 'select', options: { '': 'Default', 1: '1' } },
						{ id: 'autosave_interval', type: 'select', options: { '': 'Default', 120: '2 minutes' } },
						{ id: 'page_cache_ttl', type: 'select', default: 3600, options: { 300: '5 min', 3600: '1 h' } },
					],
				},
			],
		};
		expect( buildInitialFieldValues( fields, { limit_post_revisions: '', page_cache_ttl: '' } ) ).toEqual( {
			heartbeat_frequency: '',
			limit_post_revisions: '',
			autosave_interval: '',
			page_cache_ttl: '3600',
		} );
		expect( buildInitialFieldValues( fields, { autosave_interval: 120 } ).autosave_interval ).toBe( '120' );
	} );

	it.each( [ true, 1, '1', 'true' ] )( 'normalizes truthy toggle value %p to true', ( value ) => {
		expect( normalizeFieldValue( { type: 'toggle' }, value ) ).toBe( true );
	} );

	it.each( [ false, 0, '0', '', null, undefined ] )( 'normalizes falsey toggle value %p to false', ( value ) => {
		expect( normalizeFieldValue( { type: 'toggle' }, value ) ).toBe( false );
	} );

	it( 'normalizes form values to the types emitted by WordPress controls', () => {
		expect( normalizeFieldValue( { type: 'select' }, 900 ) ).toBe( '900' );
		expect( normalizeFieldValue( { type: 'textarea' }, [ 'one', 'two' ] ) ).toBe( 'one\ntwo' );
		expect( normalizeFieldValue( { type: 'text' }, null ) ).toBe( '' );
	} );

	it( 'builds a stable initial snapshot from saved and default values', () => {
		const fields = {
			general: [
				{
					fields: [
						{ id: 'force_ssl', type: 'toggle', default: false },
						{ id: 'cache_ttl', type: 'select', default: 300 },
					],
				},
			],
		};

		expect( buildInitialFieldValues( fields, { force_ssl: 0, cache_ttl: 900 } ) ).toEqual( {
			force_ssl: false,
			cache_ttl: '900',
		} );
	} );
} );
