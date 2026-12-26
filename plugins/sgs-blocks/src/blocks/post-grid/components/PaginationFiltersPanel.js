/**
 * Post Grid — Pagination and filters inspector panel.
 */

import { __ } from '@wordpress/i18n';
import {
	PanelBody,
	SelectControl,
	TextControl,
	ToggleControl,
	Button,
} from '@wordpress/components';
import { ToolsPanel, ToolsPanelItem } from '../../../components/primitives';
import { useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import {
	DesignTokenPicker,
	ResponsiveBoxControl,
	SgsBorderControl,
	SgsLengthControl,
} from '../../../components';
import { ALL_BORDER_STYLES } from '../../../components/BorderStyleControl';
import { widthBoxOf } from '../../../utils/border-legacy-shapes';
import { patchTier } from '../../../utils';
import { spacingDefaultsFor } from '../../../utils/spacing-defaults';
import { PAGINATION_OPTIONS, FILTER_TAXONOMY_OPTIONS } from './constants';

const WEIGHT_OPTIONS = [
	{ value: '', label: __( 'Default (600)', 'sgs-blocks' ) },
	...[ 400, 500, 600, 700, 800 ].map( ( w ) => ( {
		value: String( w ),
		label: String( w ),
	} ) ),
];

const ORDER_OPTIONS = [
	{ value: 'name', label: __( 'Name (A to Z)', 'sgs-blocks' ) },
	{
		value: 'count',
		label: __( 'Number of posts (most first)', 'sgs-blocks' ),
	},
	{ value: 'term_order', label: __( 'Custom order', 'sgs-blocks' ) },
];

/** Move-up / move-down list of the taxonomy's terms; saves the ordered term IDs. */
function TermOrderList( { taxonomy, order, onChange } ) {
	const terms = useSelect(
		( select ) =>
			select( coreStore ).getEntityRecords( 'taxonomy', taxonomy, {
				per_page: 100,
				hide_empty: true,
			} ),
		[ taxonomy ]
	);
	if ( ! terms ) {
		return null;
	}
	const rank = new Map( ( order || [] ).map( ( id, i ) => [ id, i ] ) );
	const sorted = [ ...terms ].sort(
		( a, b ) =>
			( rank.get( a.id ) ?? 1e9 ) - ( rank.get( b.id ) ?? 1e9 ) ||
			a.name.localeCompare( b.name )
	);
	const move = ( index, delta ) => {
		const ids = sorted.map( ( t ) => t.id );
		const target = index + delta;
		if ( target < 0 || target >= ids.length ) {
			return;
		}
		[ ids[ index ], ids[ target ] ] = [ ids[ target ], ids[ index ] ];
		onChange( ids );
	};
	return (
		<ul className="sgs-post-grid-term-order">
			{ sorted.map( ( term, i ) => (
				<li key={ term.id }>
					<span>{ term.name }</span>
					<Button
						icon="arrow-up-alt2"
						label={ __( 'Move up', 'sgs-blocks' ) }
						disabled={ 0 === i }
						onClick={ () => move( i, -1 ) }
						size="small"
					/>
					<Button
						icon="arrow-down-alt2"
						label={ __( 'Move down', 'sgs-blocks' ) }
						disabled={ i === sorted.length - 1 }
						onClick={ () => move( i, 1 ) }
						size="small"
					/>
				</li>
			) ) }
		</ul>
	);
}

export default function PaginationFiltersPanel( {
	attributes,
	setAttributes,
	set,
} ) {
	const {
		pagination,
		showFilters,
		filterTaxonomy,
		errorMessage,
		filterOrder,
		filterTermIds,
	} = attributes;

	const chipColour = ( label, base, active, hover ) => (
		<DesignTokenPicker
			label={ label }
			states={ [
				{
					key: 'base',
					label: __( 'Normal', 'sgs-blocks' ),
					value: attributes[ base ],
					onChange: ( v ) => setAttributes( { [ base ]: v ?? '' } ),
				},
				{
					key: 'hover',
					label: __( 'Hover', 'sgs-blocks' ),
					value: attributes[ hover ],
					onChange: ( v ) => setAttributes( { [ hover ]: v ?? '' } ),
				},
				{
					key: 'active',
					label: __( 'Active chip', 'sgs-blocks' ),
					value: attributes[ active ],
					onChange: ( v ) => setAttributes( { [ active ]: v ?? '' } ),
				},
			] }
		/>
	);

	return (
		<PanelBody
			title={ __( 'Pagination & Filters', 'sgs-blocks' ) }
			initialOpen={ false }
		>
			<SelectControl
				label={ __( 'Pagination', 'sgs-blocks' ) }
				value={ pagination }
				options={ PAGINATION_OPTIONS }
				onChange={ set( 'pagination' ) }
				__nextHasNoMarginBottom
				__next40pxDefaultSize
			/>
			<ToggleControl
				label={ __( 'Show filter buttons', 'sgs-blocks' ) }
				checked={ showFilters }
				onChange={ set( 'showFilters' ) }
				__nextHasNoMarginBottom
			/>
			{ showFilters && (
				<SelectControl
					label={ __( 'Filter taxonomy', 'sgs-blocks' ) }
					value={ filterTaxonomy }
					options={ FILTER_TAXONOMY_OPTIONS }
					onChange={ set( 'filterTaxonomy' ) }
					__nextHasNoMarginBottom
					__next40pxDefaultSize
				/>
			) }
			{ showFilters && (
				<>
					<SelectControl
						label={ __( 'Filter order', 'sgs-blocks' ) }
						value={ filterOrder || 'name' }
						options={ ORDER_OPTIONS }
						onChange={ set( 'filterOrder' ) }
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					{ 'term_order' === filterOrder && (
						<TermOrderList
							taxonomy={ filterTaxonomy }
							order={ filterTermIds }
							onChange={ ( ids ) =>
								setAttributes( { filterTermIds: ids } )
							}
						/>
					) }
					<ToolsPanel
						label={ __( 'Filter chip look', 'sgs-blocks' ) }
						resetAll={ () =>
							setAttributes( {
								filterBackground: '',
								filterActiveBackground: '',
								filterTextColour: '',
								filterActiveTextColour: '',
								filterBackgroundHover: '',
								filterTextColourHover: '',
								filterBorderColour: '',
								filterBorderColourHover: '',
								filterActiveBorderColour: '',
								filterBorderWidth: '2px',
								filterActiveBorderWidth: '3px',
								filterMinHeight: '',
								filterPadding: {},
								filterFontWeight: '',
							} )
						}
					>
						<ToolsPanelItem
							label={ __( 'Filter fill', 'sgs-blocks' ) }
							isShownByDefault
							hasValue={ () =>
								!! (
									attributes.filterBackground ||
									attributes.filterBackgroundHover ||
									attributes.filterActiveBackground
								)
							}
							onDeselect={ () =>
								setAttributes( {
									filterBackground: '',
									filterBackgroundHover: '',
									filterActiveBackground: '',
								} )
							}
						>
							{ chipColour(
								__( 'Filter fill', 'sgs-blocks' ),
								'filterBackground',
								'filterActiveBackground',
								'filterBackgroundHover'
							) }
						</ToolsPanelItem>
						<ToolsPanelItem
							label={ __( 'Filter text colour', 'sgs-blocks' ) }
							isShownByDefault
							hasValue={ () =>
								!! (
									attributes.filterTextColour ||
									attributes.filterTextColourHover ||
									attributes.filterActiveTextColour
								)
							}
							onDeselect={ () =>
								setAttributes( {
									filterTextColour: '',
									filterTextColourHover: '',
									filterActiveTextColour: '',
								} )
							}
						>
							{ chipColour(
								__( 'Filter text colour', 'sgs-blocks' ),
								'filterTextColour',
								'filterActiveTextColour',
								'filterTextColourHover'
							) }
						</ToolsPanelItem>
						<ToolsPanelItem
							label={ __( 'Filter border', 'sgs-blocks' ) }
							isShownByDefault
							hasValue={ () =>
								'2px' !== attributes.filterBorderWidth ||
								!! attributes.filterBorderColour ||
								!! attributes.filterBorderColourHover
							}
							onDeselect={ () =>
								setAttributes( {
									filterBorderWidth: '2px',
									filterBorderColour: '',
									filterBorderColourHover: '',
								} )
							}
						>
							<SgsBorderControl
								label={ __( 'Filter border width', 'sgs-blocks' ) }
								widthValues={ widthBoxOf(
									attributes.filterBorderWidth
								) }
								onWidthChange={ ( next ) =>
									setAttributes( { filterBorderWidth: next } )
								}
								styleOptions={ ALL_BORDER_STYLES }
								colourLabel={ __(
									'Filter border colour',
									'sgs-blocks'
								) }
								colourStates={ [
									{
										key: 'normal',
										label: __( 'Normal', 'sgs-blocks' ),
										value: attributes.filterBorderColour,
										onChange: ( val ) =>
											setAttributes( {
												filterBorderColour: val ?? '',
											} ),
										linked: true,
									},
									{
										key: 'hover',
										label: __( 'Hover', 'sgs-blocks' ),
										value: attributes.filterBorderColourHover,
										onChange: ( val ) =>
											setAttributes( {
												filterBorderColourHover:
													val ?? '',
											} ),
										linked: true,
									},
								] }
							/>
						</ToolsPanelItem>
						<ToolsPanelItem
							label={ __( 'Active filter border', 'sgs-blocks' ) }
							hasValue={ () =>
								'3px' !== attributes.filterActiveBorderWidth ||
								!! attributes.filterActiveBorderColour
							}
							onDeselect={ () =>
								setAttributes( {
									filterActiveBorderWidth: '3px',
									filterActiveBorderColour: '',
								} )
							}
						>
							<SgsBorderControl
								label={ __(
									'Active filter border width',
									'sgs-blocks'
								) }
								widthValues={ widthBoxOf(
									attributes.filterActiveBorderWidth
								) }
								onWidthChange={ ( next ) =>
									setAttributes( {
										filterActiveBorderWidth: next,
									} )
								}
								styleOptions={ ALL_BORDER_STYLES }
								colourLabel={ __(
									'Active filter border colour',
									'sgs-blocks'
								) }
								colourStates={ [
									{
										key: 'normal',
										label: __( 'Normal', 'sgs-blocks' ),
										value: attributes.filterActiveBorderColour,
										onChange: ( val ) =>
											setAttributes( {
												filterActiveBorderColour:
													val ?? '',
											} ),
										linked: true,
									},
								] }
							/>
						</ToolsPanelItem>
						<ToolsPanelItem
							label={ __( 'Filter padding', 'sgs-blocks' ) }
							hasValue={ () =>
								!! attributes.filterPadding &&
								Object.keys( attributes.filterPadding ).length >
									0
							}
							onDeselect={ () =>
								setAttributes( { filterPadding: {} } )
							}
						>
							<ResponsiveBoxControl
								label={ __( 'Filter padding', 'sgs-blocks' ) }
								presets
								defaults={ spacingDefaultsFor(
									'sgs/post-grid',
									'filterPadding'
								) }
								values={ {
									base:
										attributes.filterPadding?.desktop ?? {},
									tablet:
										attributes.filterPadding?.tablet ?? {},
									mobile:
										attributes.filterPadding?.mobile ?? {},
								} }
								onChange={ ( tier, next ) => {
									const tierMap = {
										base: 'desktop',
										tablet: 'tablet',
										mobile: 'mobile',
									};
									patchTier(
										attributes,
										setAttributes,
										'filterPadding',
										tierMap[ tier ],
										next
									);
								} }
							/>
						</ToolsPanelItem>
						<ToolsPanelItem
							label={ __(
								'Filter minimum height',
								'sgs-blocks'
							) }
							hasValue={ () => !! attributes.filterMinHeight }
							onDeselect={ () =>
								setAttributes( { filterMinHeight: '' } )
							}
						>
							<SgsLengthControl
								label={ __(
									'Filter minimum height',
									'sgs-blocks'
								) }
								value={ attributes.filterMinHeight || '' }
								onChange={ ( v ) =>
									setAttributes( {
										filterMinHeight: v ?? '',
									} )
								}
								help={ __(
									'Empty keeps 44px, the touch-target minimum.',
									'sgs-blocks'
								) }
								presets={ false }
							/>
						</ToolsPanelItem>
						<ToolsPanelItem
							label={ __( 'Filter font weight', 'sgs-blocks' ) }
							hasValue={ () => !! attributes.filterFontWeight }
							onDeselect={ () =>
								setAttributes( { filterFontWeight: '' } )
							}
						>
							<SelectControl
								label={ __(
									'Filter font weight',
									'sgs-blocks'
								) }
								value={ attributes.filterFontWeight || '' }
								options={ WEIGHT_OPTIONS }
								onChange={ set( 'filterFontWeight' ) }
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							/>
						</ToolsPanelItem>
					</ToolsPanel>
				</>
			) }
			{ ( 'none' !== pagination || showFilters ) && (
				<TextControl
					label={ __(
						'Message if posts fail to load',
						'sgs-blocks'
					) }
					help={ __(
						'Shown on the live site when a page or filter cannot load. Leave empty to keep the posts that were showing.',
						'sgs-blocks'
					) }
					value={ errorMessage || '' }
					onChange={ set( 'errorMessage' ) }
					__nextHasNoMarginBottom
					__next40pxDefaultSize
				/>
			) }
		</PanelBody>
	);
}
