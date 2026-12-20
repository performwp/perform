import { createContext, useContext, useRef, useState } from '@wordpress/element';

export const ReportUpdates = createContext( null );

// The navigation shell outlives each panel. Only the latest request for a report may publish.
export const useReportUpdates = () => {
	const [ reports, setReports ] = useState( {} );
	const requests = useRef( {} );
	const begin = ( key ) => {
		const request = Symbol( key );
		requests.current[ key ] = request;
		return ( value, pluginImpact ) => {
			if ( requests.current[ key ] === request ) {
				setReports( ( previous ) => ( {
					...previous,
					[ key ]: value,
					...( pluginImpact ? { pluginImpact } : {} ),
				} ) );
			}
		};
	};
	return [ reports, begin ];
};

export const useReportSnapshot = ( key, initial ) => {
	const begin = useContext( ReportUpdates );
	const [ local, setLocal ] = useState( initial );
	return begin ? [ initial, () => begin( key ) ] : [ local, () => setLocal ];
};
