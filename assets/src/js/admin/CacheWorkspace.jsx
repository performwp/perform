import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { BoltIcon, ChartBarIcon, ClockIcon, ShieldCheckIcon } from '@heroicons/react/24/outline';
import CacheStatsPanel from './CacheStatsPanel';
import { MetricStrip, ReportBackButton, SettingsGroup, WorkspaceHeader } from './WorkspaceLayout';

const findFields = ( sections, ids ) => {
	const fieldMap = new Map(
		sections.flatMap( ( section ) => section.fields || [] ).map( ( field ) => [ field.id, field ] )
	);
	return ids.map( ( id ) => fieldMap.get( id ) ).filter( Boolean );
};

const CacheWorkspace = ( {
	sections = [],
	dashboard = {},
	fieldValues,
	onFieldChange,
	onNavigate,
	showActivity = false,
} ) => {
	if ( showActivity ) {
		return (
			<div className="perform-workspace">
				<ReportBackButton label={ __( 'Back to cache', 'perform' ) } onClick={ () => onNavigate( 'cache' ) } />
				<WorkspaceHeader
					eyebrow={ __( 'Measured locally', 'perform' ) }
					title={ __( 'Cache activity', 'perform' ) }
					description={ __(
						'Review how this site uses ready-made pages and where uncached requests need attention.',
						'perform'
					) }
				/>
				<CacheStatsPanel />
			</div>
		);
	}

	const cache = dashboard.cache || {};
	const isEnabled = dashboard.pageCacheEnabled ?? Boolean( fieldValues.enable_page_cache );
	const cachedVisits = ( cache.hits || 0 ) + ( cache.staleHits || 0 );
	const recommended = findFields( sections, [
		'enable_page_cache',
		'page_cache_ttl',
		'page_cache_swr_ttl',
		'enable_cache_preload',
	] );
	const exclusions = findFields( sections, [
		'cache_separate_query_params',
		'cache_bypass_exact_paths',
		'cache_bypass_path_prefixes',
		'cache_bypass_query_params',
		'cache_bypass_cookie_names',
		'cache_bypass_cookie_prefixes',
	] );
	const observability = findFields( sections, [ 'cache_slow_request_threshold_ms' ] );

	return (
		<div className="perform-workspace">
			<WorkspaceHeader
				title={ __( 'Page cache', 'perform' ) }
				description={ __( 'Choose which pages to cache and when to refresh them.', 'perform' ) }
				status={ isEnabled ? __( 'Active', 'perform' ) : __( 'Not active', 'perform' ) }
				statusType={ isEnabled ? 'success' : 'neutral' }
				actions={
					<Button variant="primary" onClick={ () => onNavigate( 'cache-stats' ) }>
						{ __( 'View cache activity', 'perform' ) }
					</Button>
				}
			/>
			{ cache.hasStats && (
				<MetricStrip
					label={ __( 'Cache performance', 'perform' ) }
					metrics={ [
						{
							icon: ChartBarIcon,
							label: __( 'Hit rate', 'perform' ),
							value: `${ cache.hitRatio || 0 }%`,
						},
						{
							icon: BoltIcon,
							label: __( 'Cached visits', 'perform' ),
							value: cachedVisits,
						},
						{
							icon: ClockIcon,
							label: __( 'Slow uncached pages', 'perform' ),
							value: cache.slowUncachedCount || 0,
						},
					] }
					note={ __( 'Based on activity observed on this WordPress site.', 'perform' ) }
				/>
			) }
			<div className="perform-workspace-groups">
				<SettingsGroup
					title={ __( 'Cache settings', 'perform' ) }
					fields={ recommended }
					fieldValues={ fieldValues }
					onFieldChange={ onFieldChange }
					icon={ ShieldCheckIcon }
					defaultOpen
				/>
				<SettingsGroup
					title={ __( 'Cache exclusions', 'perform' ) }
					description={ __(
						'Configure bypass rules for checkout, account, preview, session, and other dynamic requests.',
						'perform'
					) }
					fields={ exclusions }
					fieldValues={ fieldValues }
					onFieldChange={ onFieldChange }
					icon={ ShieldCheckIcon }
				/>
				<SettingsGroup
					title={ __( 'Performance thresholds', 'perform' ) }
					description={ __( 'Choose when an uncached request should be highlighted for review.', 'perform' ) }
					fields={ observability }
					fieldValues={ fieldValues }
					onFieldChange={ onFieldChange }
					icon={ ChartBarIcon }
				/>
			</div>
		</div>
	);
};

export { findFields };
export default CacheWorkspace;
