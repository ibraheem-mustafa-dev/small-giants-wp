/**
 * The inspector rows of the shop settings (includes/woocommerce/shop-settings/settings.json): one row per attribute, drawn by the
 * standard controls the table's `control` names, grouped into one panel per owner block.
 *
 * A cleared row is removed from the block (written as `undefined`), so an unset setting leaves no trace in the saved markup and
 * the theme's own look holds.
 *
 * @package
 */
import { __, sprintf } from '@wordpress/i18n';
import { Button, PanelBody, SelectControl } from '@wordpress/components';
import { useState, useEffect } from '@wordpress/element';
import { useSelect } from '@wordpress/data';
import apiFetch from '@wordpress/api-fetch';
import {
	CloseIconSizeControl,
	CloseIconStrokeControl,
	DesignTokenPicker,
	ResponsiveOverride,
	SgsBooleanField,
	SgsFreeTextField,
	SgsGapControl,
	SgsLengthControl,
} from '../../../components';
import { resolveResponsiveTier } from '../../../utils/responsive';
import table from '../../../../includes/woocommerce/shop-settings/settings.json';
import { SHOP_SETTING_PANELS, SHOP_SETTING_STRINGS } from './strings.generated';

const TIERS = [ 'desktop', 'tablet', 'mobile' ];

/** The rows by owner block name. */
export const SHOP_SETTING_ROWS = table.settings.reduce( ( byBlock, row ) => {
	const block = row.blocks[ 0 ];
	byBlock[ block ] = [ ...( byBlock[ block ] || [] ), row ];
	return byBlock;
}, {} );

const isBlank = ( v ) => undefined === v || null === v || '' === v;

/**
 * A tier object with its blank tiers dropped, or undefined when none holds a value.
 *
 * @param {Object|undefined} value Tier object.
 * @return {Object|undefined} The cleaned object.
 */
export const cleanTiers = ( value ) => {
	const kept = {};
	TIERS.forEach( ( tier ) => {
		if ( value && ! isBlank( value[ tier ] ) ) {
			kept[ tier ] = value[ tier ];
		}
	} );
	return Object.keys( kept ).length ? kept : undefined;
};

/**
 * The unit list a length control takes: objects for the spacing scale, plain strings for the font-size scale.
 * @param {Object}  row   The settings.json row.
 * @param {boolean} plain True for plain unit strings.
 * @return {Array} The unit list.
 */
const unitList = ( row, plain ) =>
	( row.units || [ 'px', 'rem', 'em' ] ).map( ( u ) =>
		plain ? u : { value: u, label: u }
	);

/**
 * One row.
 *
 * @param {Object}   props               Props.
 * @param {Object}   props.row           The settings.json row.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Block setAttributes.
 * @return {JSX.Element|null} The control.
 */
function ShopSettingRow( { row, attributes, setAttributes } ) {
	const value = attributes[ row.attr ];
	const set = ( next ) =>
		setAttributes( { [ row.attr ]: isBlank( next ) ? undefined : next } );
	const strings = SHOP_SETTING_STRINGS[ row.attr ];
	const label = strings.label;
	const help = strings.help;
	const fontScale = 'typography' === row.role;

	// The close cross's size and line thickness are the shared close-button set (src/components/CloseIconControls.js).
	if ( 'close-icon-size' === row.shared ) {
		return (
			<CloseIconSizeControl
				label={ label }
				help={ help }
				value={ value }
				units={ unitList( row, false ) }
				onChange={ ( obj ) =>
					setAttributes( { [ row.attr ]: cleanTiers( obj ) } )
				}
			/>
		);
	}
	if ( 'close-icon-stroke' === row.shared ) {
		return (
			<CloseIconStrokeControl
				label={ label }
				help={ help }
				value={ value }
				units={ unitList( row, false ) }
				onChange={ set }
			/>
		);
	}

	switch ( row.control ) {
		case 'length-tier':
		case 'gap-tier':
		case 'count-tier':
			return (
				<ResponsiveOverride
					label={ label }
					value={ value }
					onChange={ ( obj ) =>
						setAttributes( { [ row.attr ]: cleanTiers( obj ) } )
					}
				>
					{ ( { tier, ownValue, setOwnValue } ) => {
						const inherited =
							ownValue ||
							resolveResponsiveTier( value || {}, tier ).value ||
							'';
						if ( 'gap-tier' === row.control ) {
							return (
								<SgsGapControl
									label={ label }
									hideLabelFromVision
									value={ ownValue }
									placeholder={
										ownValue ? undefined : inherited
									}
									help={ help }
									presets
									onChange={ setOwnValue }
								/>
							);
						}
						if ( 'count-tier' === row.control ) {
							return (
								<SgsFreeTextField
									type="range"
									label={ label }
									hideLabelFromVision
									value={
										ownValue
											? Number( ownValue )
											: undefined
									}
									min={ row.min }
									max={ row.max }
									allowReset
									initialPosition={
										inherited
											? Number( inherited )
											: undefined
									}
									help={ help }
									onChange={ ( n ) => setOwnValue( n ) }
								/>
							);
						}
						return (
							<SgsLengthControl
								label={ label }
								hideLabelFromVision
								scale={ fontScale ? 'font-size' : 'spacing' }
								value={ ownValue }
								placeholder={ ownValue ? undefined : inherited }
								units={ unitList( row, fontScale ) }
								help={ help }
								onChange={ setOwnValue }
							/>
						);
					} }
				</ResponsiveOverride>
			);
		case 'length':
			return (
				<SgsLengthControl
					label={ label }
					scale={ fontScale ? 'font-size' : 'spacing' }
					value={ value || '' }
					units={ unitList( row, fontScale ) }
					help={ help }
					onChange={ set }
				/>
			);
		case 'range':
			return (
				<SgsFreeTextField
					type="range"
					label={ label }
					value={ isBlank( value ) ? undefined : Number( value ) }
					min={ row.min }
					max={ row.max }
					allowReset
					help={ help }
					onChange={ set }
				/>
			);
		case 'toggle':
			return (
				<SgsBooleanField
					label={ label }
					checked={ !! value }
					help={ help }
					onChange={ ( on ) => set( on ? true : undefined ) }
				/>
			);
		case 'select':
			return (
				<SelectControl
					label={ label }
					help={ help }
					value={ value || '' }
					options={ row.options.map( ( o, i ) => ( {
						value: o.value,
						label: strings.options[ i ],
					} ) ) }
					onChange={ set }
					__nextHasNoMarginBottom
					__next40pxDefaultSize
				/>
			);
		case 'select-width':
			return (
				<SelectWidthRow
					row={ row }
					strings={ strings }
					value={ value }
					set={ set }
				/>
			);
		case 'text':
			return (
				<SgsFreeTextField
					label={ label }
					value={ value || '' }
					help={ help }
					onChange={ set }
				/>
			);
		case 'number':
			return (
				<SgsFreeTextField
					type="number"
					label={ label }
					value={ value || '' }
					min={ row.min }
					max={ row.max }
					step={ row.step }
					help={ help }
					onChange={ ( n ) => set( isBlank( n ) ? '' : String( n ) ) }
				/>
			);
		case 'colour':
			return (
				<DesignTokenPicker
					linked
					clearable
					label={ label }
					states={ [
						{
							key: 'normal',
							label: __( 'Normal', 'sgs-blocks' ),
							value: value || '',
							onChange: ( picked ) => set( picked || undefined ),
							linked: true,
						},
					] }
				/>
			);
		case 'taxonomy-list':
		case 'taxonomy-words':
			return (
				<TaxonomyListRow
					wordsLabel={
						'taxonomy-words' === row.control
							? strings.wordsLabel
							: undefined
					}
					label={ label }
					help={ help }
					rows={ Array.isArray( value ) ? value : [] }
					onChange={ ( rows ) =>
						set( rows.length ? rows : undefined )
					}
				/>
			);
		case 'options-list':
			return (
				<OptionsListRow
					keyLabel={ strings.keyLabel }
					wordsLabel={ strings.wordsLabel }
					label={ label }
					help={ help }
					rows={ Array.isArray( value ) ? value : [] }
					onChange={ ( rows ) =>
						set( rows.length ? rows : undefined )
					}
				/>
			);
		default:
			return null;
	}
}

/**
 * A select of the saved tier values plus a Custom width choice that shows a number control: the attribute is one string, blank
 * (the default), a tier value, or a whole number of px for a custom width. Picking Custom width clears the stored value until a
 * width is typed, so what is saved is always what renders.
 *
 * @param {Object}   props         Props.
 * @param {Object}   props.row     The settings.json row.
 * @param {Object}   props.strings The row's translated strings.
 * @param {string}   props.value   Stored value.
 * @param {Function} props.set     Writes the next stored value (blank clears it).
 * @return {JSX.Element} The select and, for a custom width, the number control.
 */
function SelectWidthRow( { row, strings, value, set } ) {
	const tiers = row.options.map( ( o ) => o.value );
	const savedCustom =
		! isBlank( value ) && ! tiers.includes( String( value ) );
	const [ picked, setPicked ] = useState( false );
	const custom = picked || savedCustom;
	return (
		<>
			<SelectControl
				label={ strings.label }
				help={ strings.help }
				value={ custom ? 'custom' : value || '' }
				options={ [
					...row.options.map( ( o, i ) => ( {
						value: o.value,
						label: strings.options[ i ],
					} ) ),
					{ value: 'custom', label: strings.custom.label },
				] }
				onChange={ ( next ) => {
					setPicked( 'custom' === next );
					set( 'custom' === next ? undefined : next );
				} }
				__nextHasNoMarginBottom
				__next40pxDefaultSize
			/>
			{ custom && (
				<SgsFreeTextField
					type="number"
					label={ strings.custom.widthLabel }
					value={ savedCustom ? String( value ) : '' }
					min={ row.min }
					max={ row.max }
					step={ row.step }
					help={ strings.custom.widthHelp }
					onChange={ ( n ) =>
						set(
							isBlank( n ) || ! Number.isFinite( Number( n ) )
								? ''
								: String( Math.round( Number( n ) ) )
						)
					}
				/>
			) }
		</>
	);
}

/**
 * The product taxonomies a shop filter can offer: the public ones the editor lists (category, brand, tag) and WooCommerce's
 * product attributes, which only its own endpoint lists.
 *
 * @return {Object[]} Options of taxonomy name and label.
 */
function useProductTaxonomies() {
	const taxonomies = useSelect(
		( select ) => select( 'core' ).getTaxonomies( { per_page: -1 } ),
		[]
	);
	const [ attributes, setAttributeList ] = useState( [] );
	useEffect( () => {
		apiFetch( { path: '/wc/v3/products/attributes?per_page=100' } )
			.then( setAttributeList )
			.catch( () => setAttributeList( [] ) );
	}, [] );
	return [
		...( taxonomies || [] )
			.filter(
				( t ) =>
					t.types?.includes( 'product' ) &&
					! t.slug.startsWith( 'pa_' )
			)
			.map( ( t ) => ( { value: t.slug, label: t.name } ) ),
		...attributes.map( ( a ) => ( { value: a.slug, label: a.name } ) ),
	];
}

/**
 * An ordered list of product taxonomies, one select per row, each with a words field when `wordsLabel` is given.
 *
 * @param {Object}   props              Props.
 * @param {string}   props.label        Label.
 * @param {string}   props.help         Help line.
 * @param {Array}    props.rows         Stored taxonomy names, or rows of `taxonomy` and `words` (either or both), in order.
 * @param {Function} props.onChange     Receives the next list, in the shape it was given.
 * @param {string}   [props.wordsLabel] Label of each row's words field; rows are objects when set.
 * @return {JSX.Element} The rows.
 */
function TaxonomyListRow( { label, help, rows, onChange, wordsLabel } ) {
	const options = useProductTaxonomies();
	const taxonomies = rows.map( ( r ) =>
		'string' === typeof r ? r : r.taxonomy
	);
	const unused = options.filter( ( o ) => ! taxonomies.includes( o.value ) );
	const update = ( index, next ) =>
		onChange( rows.map( ( row, i ) => ( i === index ? next : row ) ) );
	return (
		<fieldset className="sgs-shop-options-list">
			<legend>{ label }</legend>
			{ help && (
				<p className="components-base-control__help">{ help }</p>
			) }
			{ taxonomies.map( ( taxonomy, index ) => (
				<div key={ taxonomy } className="sgs-shop-options-list__row">
					<SelectControl
						label={ sprintf(
							/* translators: %d: place in the list. */
							__( 'Filter %d', 'sgs-blocks' ),
							index + 1
						) }
						value={ taxonomy }
						options={ [
							// A saved taxonomy the site no longer lists keeps its own name.
							...( options.some( ( o ) => o.value === taxonomy )
								? []
								: [ { value: taxonomy, label: taxonomy } ] ),
							...options,
						] }
						onChange={ ( next ) =>
							update(
								index,
								'string' !== typeof rows[ index ]
									? { ...rows[ index ], taxonomy: next }
									: next
							)
						}
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					{ wordsLabel && (
						<SgsFreeTextField
							label={ wordsLabel }
							value={ rows[ index ].words || '' }
							onChange={ ( words ) =>
								update( index, { taxonomy, words } )
							}
						/>
					) }
					<Button
						variant="tertiary"
						isDestructive
						onClick={ () =>
							onChange( rows.filter( ( t, i ) => i !== index ) )
						}
					>
						{ __( 'Remove row', 'sgs-blocks' ) }
					</Button>
				</div>
			) ) }
			<Button
				variant="secondary"
				disabled={ ! unused.length }
				onClick={ () =>
					onChange( [
						...rows,
						wordsLabel
							? { taxonomy: unused[ 0 ].value, words: '' }
							: unused[ 0 ].value,
					] )
				}
			>
				{ __( 'Add a filter', 'sgs-blocks' ) }
			</Button>
		</fieldset>
	);
}

/**
 * The sort menu and the saved headings: rows of a key and the words shown for it.
 *
 * @param {Object}   props              Props.
 * @param {string}   props.label        Label.
 * @param {string}   props.help         Help line.
 * @param {Object[]} props.rows         Stored rows.
 * @param {Function} props.onChange     Receives the next rows.
 * @param {string}   [props.keyLabel]   Label of the key column (default the sort menu's).
 * @param {string}   [props.wordsLabel] Label of the words column.
 * @return {JSX.Element} The rows.
 */
function OptionsListRow( {
	label,
	help,
	rows,
	onChange,
	keyLabel = __( 'Ordering key', 'sgs-blocks' ),
	wordsLabel = __( 'Words shown', 'sgs-blocks' ),
} ) {
	const update = ( index, key, next ) =>
		onChange(
			rows.map( ( row, i ) =>
				i === index ? { ...row, [ key ]: next } : row
			)
		);
	return (
		<fieldset className="sgs-shop-options-list">
			<legend>{ label }</legend>
			{ help && (
				<p className="components-base-control__help">{ help }</p>
			) }
			{ rows.map( ( row, index ) => (
				<div key={ index } className="sgs-shop-options-list__row">
					<SgsFreeTextField
						label={ keyLabel }
						value={ row.value || '' }
						onChange={ ( next ) => update( index, 'value', next ) }
					/>
					<SgsFreeTextField
						label={ wordsLabel }
						value={ row.label || '' }
						onChange={ ( next ) => update( index, 'label', next ) }
					/>
					<Button
						variant="tertiary"
						isDestructive
						onClick={ () =>
							onChange( rows.filter( ( r, i ) => i !== index ) )
						}
					>
						{ __( 'Remove row', 'sgs-blocks' ) }
					</Button>
				</div>
			) ) }
			<Button
				variant="secondary"
				onClick={ () =>
					onChange( [ ...rows, { value: '', label: '' } ] )
				}
			>
				{ __( 'Add a row', 'sgs-blocks' ) }
			</Button>
		</fieldset>
	);
}

/**
 * A block's class tokens, to decide whether a row that names a class applies to it.
 * @param {Object} attributes Block attributes.
 * @return {string[]} The class names.
 */
const classTokens = ( attributes ) =>
	String( attributes.className || '' )
		.split( /\s+/ )
		.filter( Boolean );

/**
 * Whether the Site Editor is editing one of the shop's templates (`copy.templates`, '*' ending a prefix).
 *
 * @return {boolean} True in a shop template.
 */
function useShopTemplate() {
	return useSelect( ( select ) => {
		const editor = select( 'core/editor' );
		if ( 'wp_template' !== editor?.getCurrentPostType?.() ) {
			return false;
		}
		const slug = String( editor.getCurrentPostId() ).split( '//' ).pop();
		return table.copy.templates.some( ( t ) =>
			t.endsWith( '*' ) ? slug.startsWith( t.slice( 0, -1 ) ) : slug === t
		);
	}, [] );
}

/**
 * The panels of one block: one per panel title, holding the rows that apply to it (a row that names a class applies to a block
 * carrying that class only; a `shop_templates` row shows in a shop template, on a page with product filters, or once it
 * holds a value).
 *
 * @param {Object}   props               Props.
 * @param {string}   props.name          Block name.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Block setAttributes.
 * @return {JSX.Element|null} The panels.
 */
export function ShopSettingPanels( { name, attributes, setAttributes } ) {
	const tokens = classTokens( attributes );
	const inShopTemplate = useShopTemplate();
	// A page with its own filtered product list is a listing too.
	const hasOwnList = useSelect(
		( select ) =>
			select( 'core/block-editor' ).getGlobalBlockCount(
				'woocommerce/product-filters'
			) > 0,
		[]
	);
	const rows = ( SHOP_SETTING_ROWS[ name ] || [] ).filter(
		( row ) =>
			( ! row.match || tokens.includes( row.match ) ) &&
			( ! row.shop_templates ||
				inShopTemplate ||
				hasOwnList ||
				! isBlank( attributes[ row.attr ] ) )
	);
	if ( ! rows.length ) {
		return null;
	}
	const panels = [ ...new Set( rows.map( ( row ) => row.panel ) ) ];
	return (
		<>
			{ panels.map( ( panel ) => (
				<PanelBody
					key={ panel }
					title={ SHOP_SETTING_PANELS[ panel ] }
					initialOpen={ false }
				>
					{ rows
						.filter( ( row ) => row.panel === panel )
						.map( ( row ) => (
							<ShopSettingRow
								key={ row.attr }
								row={ row }
								attributes={ attributes }
								setAttributes={ setAttributes }
							/>
						) ) }
				</PanelBody>
			) ) }
		</>
	);
}
