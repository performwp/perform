export const normalizeFieldValue = ( field, value ) => {
	if ( 'toggle' === field.type ) {
		return true === value || 1 === value || '1' === value || 'true' === value;
	}

	if ( Array.isArray( value ) ) {
		return 'textarea' === field.type ? value.join( '\n' ) : value.map( String );
	}

	return null === value || typeof value === 'undefined' ? '' : String( value );
};

const initialFieldValue = ( field, saved ) => {
	if ( 'select' === field.type && ( null === saved || undefined === saved || '' === saved ) ) {
		// Numeric object keys sort before the empty WordPress default, regardless of PHP order.
		const options = field.options || {};
		if ( Object.prototype.hasOwnProperty.call( options, '' ) ) {
			return '';
		}
		const first = Array.isArray( options ) ? ( options[ 0 ]?.value ?? options[ 0 ] ) : Object.keys( options )[ 0 ];
		return String( field.default ?? first ?? '' );
	}
	return normalizeFieldValue( field, saved ?? field.default );
};

export const buildInitialFieldValues = ( fields = {}, savedSettings = {} ) => {
	const values = {};

	Object.keys( fields ).forEach( ( tab ) => {
		fields[ tab ].forEach( ( card ) => {
			( card.fields || [] ).forEach( ( field ) => {
				values[ field.id ] = initialFieldValue( field, savedSettings[ field.id ] );
			} );
		} );
	} );

	return values;
};
