import { __ } from '@wordpress/i18n';
import { Fragment } from '@wordpress/element';
import {
	useBlockProps,
	InspectorControls,
	useSettings,
} from '@wordpress/block-editor';
import { iconListPreview } from './preview-style';
import { useEntityRecords } from '@wordpress/core-data';
import {
	BaseControl,
	PanelBody,
	SelectControl,
	TextControl,
	ToggleControl,
	Button,
	Notice,
} from '@wordpress/components';
import {
	IconPicker,
	IconPreview,
	TypographyControls,
	SgsColourPanel,
	fillRow,
	textRow,
	SgsBorderControl,
	ResponsiveOverride,
	GradientCapableColourControl,
	DesignTokenPicker,
	SgsGapControl,
	SgsLengthControl,
	SeparatorsPanel,
	LinkUnderlineControl,
	LinkPopoverField,
	ResponsiveBoxControls,
} from '../../components';
import { ALL_BORDER_STYLES } from '../../components/BorderStyleControl';
import { parseGap } from '../../components/SgsGapControl';
import { SITE_INFO_ADMIN_URL } from '../icon/icon-state';
import { LINK_SOURCES_ALL } from '../../shared/link-source-options';
import { resolveLinkSource } from '../../utils/link-source';
import {
	CONTENT_SOURCE_OPTIONS,
	usesSiteInfo,
	siteInfoItemPreview,
	contentSourcePatch,
} from './site-info-items';
import ItemEffectsPanel from '../../shared/nav-menu-panels/ItemEffectsPanel';
import {
	colourVar,
	gapVar,
	usePreviewTier,
	tierBoxLonghands,
	sgsBorderPreview,
	borderWidthIsSet,
	linkUnderlinePreviewCss,
	tierValueOf,
} from '../../utils';
import { useSeparatorsCanvas } from '../../shared/separators/useSeparatorsCanvas';
import {
	ToggleGroupControl,
	ToggleGroupControlOption,
} from '../../components/primitives';

import AuthoredText from '../../components/AuthoredText';
import SgsFreeTextField from '../../components/SgsFreeTextField';
import { typographyPreviewStyle } from '../../utils/typography-preview';
// The icon sources render.php's $render_icon draws (lucide, emoji, wp-icon, dashicon): the picker offers only these.
const ICON_LIST_SOURCES = [ 'lucide', 'emoji', 'wp-icon', 'dashicon' ];

const ICON_SIZE_OPTIONS = [
	{ label: __( 'Small', 'sgs-blocks' ), value: 'small' },
	{ label: __( 'Medium', 'sgs-blocks' ), value: 'medium' },
	{ label: __( 'Large', 'sgs-blocks' ), value: 'large' },
];

// FR-36-26c — no JSON `enum` on headingLevel/markerType (an out-of-enum
// stored value is otherwise silently coerced to the block.json default), so
// both are validated the same way in render.php; these options are the UI
// side of that same allowlist.
const HEADING_LEVEL_OPTIONS = [
	{ label: __( 'H2', 'sgs-blocks' ), value: 'h2' },
	{ label: __( 'H3', 'sgs-blocks' ), value: 'h3' },
	{ label: __( 'H4', 'sgs-blocks' ), value: 'h4' },
	{ label: __( 'H5', 'sgs-blocks' ), value: 'h5' },
	{ label: __( 'H6', 'sgs-blocks' ), value: 'h6' },
	{ label: __( 'Paragraph', 'sgs-blocks' ), value: 'p' },
];

// FR-36-26c — no JSON `enum` on `source` either (same reason as
// headingLevel/markerType above); render.php validates it the same way.
const SOURCE_OPTIONS = [
	{ label: __( 'Typed items', 'sgs-blocks' ), value: 'typed' },
	{ label: __( 'WordPress menu', 'sgs-blocks' ), value: 'menu' },
];

const MARKER_TYPE_OPTIONS = [
	{ label: __( 'Icon', 'sgs-blocks' ), value: 'icon' },
	{ label: __( 'Emoji', 'sgs-blocks' ), value: 'emoji' },
	{ label: __( 'Bullet', 'sgs-blocks' ), value: 'bullet' },
	{ label: __( 'Numbered', 'sgs-blocks' ), value: 'numbered' },
	{ label: __( 'None', 'sgs-blocks' ), value: 'none' },
];

// Per-item slug → Lucide name, for items that store `{icon: slug}`.
const LEGACY_ICON_MAP = {
	check: 'check',
	'star-filled': 'star',
	'arrow-right': 'arrow-right',
	shipping: 'truck',
	shield: 'shield',
	payment: 'credit-card',
	globe: 'globe',
	people: 'users',
};

/**
 * Resolve an item's icon to a { source, name } pair (items may store `{icon: slug}`).
 *
 * @param {Object} item     List item.
 * @param {Object} fallback Default { source, name } when the item has none.
 * @return {{source:string,name:string}} Resolved icon.
 */
function resolveItemIcon( item, fallback ) {
	if ( item.iconSource ) {
		return {
			source: item.iconSource,
			name: item.iconName || fallback.name,
		};
	}
	if ( item.icon ) {
		return {
			source: 'lucide',
			name: LEGACY_ICON_MAP[ item.icon ] || item.icon,
		};
	}
	return fallback;
}

/**
 * Lines of text with a <br> between them, as the site prints an address.
 * @param {Array} lines Lines of text.
 */
function lineNodes( lines ) {
	return lines.map( ( line, i ) => (
		<Fragment key={ i }>
			{ i > 0 && <br /> }
			{ line }
		</Fragment>
	) );
}

/**
 * The editor message for a Site Info item the site hides: an invalid email or an unset value.
 *
 * @param {boolean} invalid True when the Site Info email is not a valid address.
 * @return {string} The long explanation shown in the item editor.
 */
function siteInfoHiddenNotice( invalid ) {
	if ( invalid ) {
		return __(
			'The email in Site Info is not a valid address, so this item is hidden on the site until you fix it.',
			'sgs-blocks'
		);
	}
	return __(
		'Not set in Site Info, so this item is hidden on the site until you add it.',
		'sgs-blocks'
	);
}

/**
 * The short canvas label for a Site Info item the site hides.
 *
 * @param {boolean} invalid True when the Site Info email is not a valid address.
 * @return {string} The label shown in place of the item text.
 */
function siteInfoHiddenLabel( invalid ) {
	if ( invalid ) {
		return __(
			'(Invalid email in Site Info, hidden on the site)',
			'sgs-blocks'
		);
	}
	return __( '(Not set in Site Info, hidden on the site)', 'sgs-blocks' );
}

// Sets an item's words to one product field, on a site with products. The words hold it as `{product:<field>}`, which may
// also be typed inside a sentence (includes/class-product-bindings.php::fill_tokens).
function ProductFieldSelect( { text, onChange } ) {
	const fields = window.sgsProductFields;
	if ( ! fields ) {
		return null;
	}
	const current = /^\{product:([a-z0-9_.\-]+)\}$/i.exec( text )?.[ 1 ] || '';
	const options = [
		{ value: '', label: __( 'None (typed text)', 'sgs-blocks' ) },
		...Object.entries( fields ).map( ( [ value, field ] ) => ( {
			value,
			label: field.label,
		} ) ),
	];
	if ( current && ! fields[ current ] ) {
		options.push( { value: current, label: current } );
	}
	return (
		<SelectControl
			label={ __( 'Product field', 'sgs-blocks' ) }
			help={ __(
				'Shows the current product’s own value. A product without one leaves the item out.',
				'sgs-blocks'
			) }
			value={ current }
			options={ options }
			onChange={ ( val ) => onChange( val ? `{product:${ val }}` : '' ) }
			__nextHasNoMarginBottom
			__next40pxDefaultSize
		/>
	);
}

function ItemEditor( { item, fallback, onChange, onRemove } ) {
	const resolved = resolveItemIcon( item, fallback );
	const fromSiteInfo = usesSiteInfo( item );
	const siteInfoPreview = siteInfoItemPreview(
		item,
		window.sgsBlocksData?.siteInfo,
		window.sgsBlocksData?.siteInfoHours
	);
	return (
		<div
			className="sgs-icon-list-item-editor"
			style={ {
				padding: '12px',
				border: '1px solid #ddd',
				borderRadius: '4px',
				marginBottom: '12px',
			} }
		>
			<IconPicker
				label={ __( 'Icon', 'sgs-blocks' ) }
				value={ resolved }
				sources={ ICON_LIST_SOURCES }
				onChange={ ( { source, name } ) =>
					onChange( {
						...item,
						iconSource: source,
						iconName: name,
						icon: undefined,
					} )
				}
			/>
			<SelectControl
				label={ __( 'Content', 'sgs-blocks' ) }
				value={ item.siteInfoSource || '' }
				options={ CONTENT_SOURCE_OPTIONS }
				onChange={ ( val ) =>
					onChange( contentSourcePatch( item, val ) )
				}
				__nextHasNoMarginBottom
				__next40pxDefaultSize
			/>
			{ fromSiteInfo ? (
				<>
					<p className="sgs-icon-list-item-editor__site-info">
						{ siteInfoPreview.hidden
							? siteInfoHiddenNotice( siteInfoPreview.invalid )
							: lineNodes( siteInfoPreview.lines ) }{ ' ' }
						<a
							href={ SITE_INFO_ADMIN_URL }
							target="_blank"
							rel="noopener noreferrer"
						>
							{ __( 'Edit in Site Info', 'sgs-blocks' ) }
						</a>
					</p>
					{ ( 'address' === item.siteInfoSource ||
						'hours' === item.siteInfoSource ) && (
						<ToggleControl
							label={
								'address' === item.siteInfoSource
									? __(
											'Link the address to its map',
											'sgs-blocks'
									  )
									: __(
											'Link to the Google Business profile',
											'sgs-blocks'
									  )
							}
							checked={ !! item.siteInfoLink }
							onChange={ ( val ) =>
								onChange( { ...item, siteInfoLink: val } )
							}
							__nextHasNoMarginBottom
						/>
					) }
				</>
			) : (
				<>
					<TextControl
						label={ __( 'Text', 'sgs-blocks' ) }
						value={ item.text || '' }
						onChange={ ( val ) =>
							onChange( { ...item, text: val } )
						}
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					<ProductFieldSelect
						text={ item.text || '' }
						onChange={ ( val ) =>
							onChange( { ...item, text: val } )
						}
					/>
				</>
			) }
			{ ( ! fromSiteInfo ||
				( 'hours' === item.siteInfoSource && item.siteInfoLink ) ) && (
				<LinkPopoverField
					label={
						fromSiteInfo
							? __(
									'Link instead of the Google Business profile (optional)',
									'sgs-blocks'
							  )
							: __( 'Link (optional)', 'sgs-blocks' )
					}
					help={ __(
						'Search your site or paste a URL to make this item a link.',
						'sgs-blocks'
					) }
					value={ {
						url: item.url || '',
						linkTarget: item.newTab ? '_blank' : '_self',
						rel: '',
						linkSource: item.linkSource || '',
					} }
					linkSources={ LINK_SOURCES_ALL }
					targetMode="boolean"
					onChange={ ( next ) => {
						const patch = { ...item };
						if ( undefined !== next.url ) {
							patch.url = next.url;
						}
						if ( undefined !== next.linkSource ) {
							patch.linkSource = next.linkSource;
						}
						if ( undefined !== next.linkTarget ) {
							patch.newTab =
								'_blank' === next.linkTarget ? true : undefined;
						}
						onChange( patch );
					} }
				/>
			) }
			<TextControl
				label={ __( 'Description (optional)', 'sgs-blocks' ) }
				help={ __(
					'A smaller second line under the text.',
					'sgs-blocks'
				) }
				value={ item.description || '' }
				onChange={ ( val ) =>
					onChange( { ...item, description: val } )
				}
				__nextHasNoMarginBottom
				__next40pxDefaultSize
			/>
			<DesignTokenPicker
				label={ __(
					'Icon background circle (this item)',
					'sgs-blocks'
				) }
				value={ item.iconBackgroundColour || '' }
				onChange={ ( val ) =>
					onChange( { ...item, iconBackgroundColour: val ?? '' } )
				}
			/>
			<GradientCapableColourControl
				label={ __( 'Icon colour (this item)', 'sgs-blocks' ) }
				states={ [
					{
						key: 'normal',
						label: __( 'Normal', 'sgs-blocks' ),
						value: item.iconColour || '',
						onChange: ( val ) =>
							onChange( { ...item, iconColour: val ?? '' } ),
						linked: true,
						gradientValue: item.iconColourGradient || '',
						onGradientChange: ( val ) =>
							onChange( {
								...item,
								iconColourGradient: val ?? '',
							} ),
					},
					{
						key: 'hover',
						label: __( 'Hover', 'sgs-blocks' ),
						value: item.iconColourHover || '',
						onChange: ( val ) =>
							onChange( { ...item, iconColourHover: val ?? '' } ),
						linked: true,
						gradientValue: item.iconColourGradientHover || '',
						onGradientChange: ( val ) =>
							onChange( {
								...item,
								iconColourGradientHover: val ?? '',
							} ),
					},
				] }
				clearable
			/>
			<GradientCapableColourControl
				label={ __( 'Text colour (this item)', 'sgs-blocks' ) }
				states={ [
					{
						key: 'normal',
						label: __( 'Normal', 'sgs-blocks' ),
						value: item.textColour || '',
						onChange: ( val ) =>
							onChange( { ...item, textColour: val ?? '' } ),
						linked: true,
					},
					{
						key: 'hover',
						label: __( 'Hover', 'sgs-blocks' ),
						value: item.textColourHover || '',
						onChange: ( val ) =>
							onChange( { ...item, textColourHover: val ?? '' } ),
						linked: true,
					},
				] }
				clearable
			/>
			<Button
				variant="secondary"
				isDestructive
				onClick={ onRemove }
				size="small"
				style={ { marginTop: '8px' } }
			>
				{ __( 'Remove item', 'sgs-blocks' ) }
			</Button>
		</div>
	);
}

export default function Edit( { attributes, setAttributes, clientId } ) {
	const previewTier = usePreviewTier();
	const {
		padding,
		margin,
		items,
		icon: defaultIconName,
		defaultIconSource,
		iconColour,
		iconColourHover,
		iconColourGradient,
		iconColourHoverGradient,
		iconSize,
		listColumns,
		markerSize,
		markerOffset,
		markerAlign,
		iconBackgroundColour,
		iconBackgroundColourHover,
		iconBoxSize,
		separators,
		itemPaddingBlock,
		itemPaddingInline,
		textColour,
		gap,
		itemGap,
		borderWidth,
		borderColour,
		borderColourGradient,
		borderColourHover,
		borderColourHoverGradient,
		borderStyle,
		heading,
		headingLevel,
		markerType,
		source,
		menuRef,
		renderLandmark,
		siblingDimOpacity,
		itemTextShiftHover,
		labelRoll,
		itemMotionDuration,
		itemMotionEasing,
		itemMotionEasingCustom,
		numberFormat,
		numberFontSize,
		numberFontWeight,
		numberGap,
		numberSuffix,
		linkUnderline,
		linkUnderlineThickness,
		linkUnderlineColour,
		linkUnderlineColourHover,
		linkUnderlineOffset,
	} = attributes;

	// Contrast check for border — warn if border fails WCAG contrast against
	// the block's own background. When there's no background set or a gradient
	// is active, skip the check entirely.
	const iconListContrastAgainst =
		attributes.backgroundColour && ! attributes.backgroundColourGradient
			? attributes.backgroundColour
			: '';
	// The ring sits on the icon circle's edge, over the circle's own fill when it has one (the fill runs under the border),
	// otherwise over the block's background.
	const iconRingContrastAgainst =
		iconBackgroundColour || iconListContrastAgainst;

	const resolvedSource = source || 'typed';

	// FR-36-26c — classic menus (Appearance → Menus, `nav_menu`
	// terms) are the primary menu source (Spec 36 FR-36-1); `menuRef` is a
	// `nav_menu` term id, listed via useEntityRecords( 'taxonomy', 'nav_menu', ... ).
	const { records: classicMenus, isResolving: isResolvingMenus } =
		useEntityRecords(
			'taxonomy',
			'nav_menu',
			{ per_page: -1 },
			{ enabled: 'menu' === resolvedSource }
		);

	const selectedMenu = ( classicMenus || [] ).find(
		( menu ) => menu.id === menuRef
	);
	const selectedMenuName = selectedMenu?.name || '';

	const menuOptions = [
		{ label: __( 'Select a menu…', 'sgs-blocks' ), value: 0 },
		...( classicMenus || [] ).map( ( menu ) => ( {
			label: menu.name || __( '(untitled menu)', 'sgs-blocks' ),
			value: menu.id,
		} ) ),
	];

	const fallback = {
		source: defaultIconSource || 'lucide',
		name: defaultIconName || 'check',
	};

	// Editor-canvas preview only (contract §A note above) — mirrors render.php's
	// scoped output so the canvas matches the frontend.
	const previewStyle = {};
	// A space or a mark after the number draws it inside the item as a counter.
	const numberDrawn =
		'numbered' === markerType &&
		( Object.values( numberGap || {} ).some( Boolean ) || !! numberSuffix );
	// Numbered-list numbers (Wave 3C U-7): the canvas mirrors render.php's
	// `::marker` rule through custom properties (a marker cannot take an inline
	// style); style.css's `--marker-numbered` rule reads them.
	if ( 'numbered' === markerType ) {
		if ( 'decimal-leading-zero' === numberFormat ) {
			// The browser's own number only: a drawn one keeps the list unstyled.
			if ( ! numberDrawn ) {
				previewStyle.listStyleType = 'decimal-leading-zero';
			}
			previewStyle[ '--sgs-ilist-num-format' ] = 'decimal-leading-zero';
		}
		const numberGapValue = tierValueOf( numberGap, previewTier );
		if ( numberGapValue ) {
			previewStyle[ '--sgs-ilist-num-gap' ] = numberGapValue;
		}
		if ( numberSuffix ) {
			previewStyle[ '--sgs-ilist-num-suffix' ] =
				JSON.stringify( numberSuffix );
		}
		if ( attributes.numberColour ) {
			previewStyle[ '--sgs-ilist-num-colour' ] = colourVar(
				attributes.numberColour
			);
		}
		if ( numberFontSize ) {
			previewStyle[ '--sgs-ilist-num-size' ] = numberFontSize;
		}
		if ( numberFontWeight ) {
			previewStyle[ '--sgs-ilist-num-weight' ] = numberFontWeight;
		}
		const numberFamily = typographyPreviewStyle(
			attributes,
			'number'
		).fontFamily;
		if ( numberFamily ) {
			previewStyle[ '--sgs-ilist-num-family' ] = numberFamily;
		}
	}
	const paddingLonghands = tierBoxLonghands(
		padding,
		previewTier,
		'padding'
	);
	Object.assign( previewStyle, paddingLonghands );
	const marginLonghands = tierBoxLonghands( margin, previewTier, 'margin' );
	Object.assign( previewStyle, marginLonghands );
	Object.assign(
		previewStyle,
		sgsBorderPreview(
			{
				widthValues: borderWidth,
				styleValue: borderStyle,
				colourValue: borderColour,
				colourGradientValue: borderColourGradient,
			},
			previewTier
		)
	);

	const resolvedMarkerType = markerType || 'icon';
	// FR-36-26c: `numbered` MUST be a real <ol> in both editor and frontend —
	// CSS counters reach neither assistive tech nor crawlers.
	const ListTag = 'numbered' === resolvedMarkerType ? 'ol' : 'ul';
	const HeadingTag = headingLevel || 'h3';

	const [ colourPalette ] = useSettings( 'color.palette' );
	const elementPreview = iconListPreview(
		attributes,
		previewTier,
		colourPalette
	);
	// List columns at the previewed tier (the narrowest tier with a value wins, falling outwards, as the front end's
	// media queries do) and the round dot marker's sizes, which style.css reads through custom properties.
	const columnsCount = parseInt(
		[ 'mobile', 'tablet', 'desktop' ]
			.slice( [ 'mobile', 'tablet', 'desktop' ].indexOf( previewTier ) )
			.map( ( t ) => ( listColumns || {} )[ t ] )
			.find( ( v ) => '' !== ( v ?? '' ) ),
		10
	);
	const columnsPreview =
		columnsCount > 0
			? {
					display: 'grid',
					gridTemplateColumns: `repeat(${ Math.min(
						columnsCount,
						12
					) }, minmax(0, 1fr))`,
			  }
			: {};
	// The spacing at the previewed tier: the narrowest tier with a value wins, falling outwards. A "row column" pair sets both
	// axes through the `gap` shorthand; the row part alone spaces the lines between rows.
	const gapValue =
		[ 'mobile', 'tablet', 'desktop' ]
			.slice( [ 'mobile', 'tablet', 'desktop' ].indexOf( previewTier ) )
			.map( ( t ) => ( gap || {} )[ t ] )
			.find( ( v ) => 'string' === typeof v && '' !== v ) || '20';
	const rowGapValue = parseGap( gapValue ).row;
	const dotPreview =
		'bullet' === markerType && markerSize
			? {
					'--sgs-ilist-dot-size': markerSize,
					'--sgs-ilist-dot-offset': markerOffset || '1.25em',
					'--sgs-ilist-dot-colour':
						colourVar( iconColour ) || 'currentColor',
			  }
			: {};
	// The ring width: a box or a tier object; an older save holds one length for every side.
	const iconRingWidthBox =
		'string' === typeof attributes.iconBoxBorderWidth &&
		'' !== attributes.iconBoxBorderWidth
			? {
					top: attributes.iconBoxBorderWidth,
					right: attributes.iconBoxBorderWidth,
					bottom: attributes.iconBoxBorderWidth,
					left: attributes.iconBoxBorderWidth,
			  }
			: attributes.iconBoxBorderWidth || {};
	const blockProps = useBlockProps( {
		className: [
			'sgs-icon-list',
			`sgs-icon-list--icon-${ iconSize }`,
			`sgs-icon-list--marker-${ resolvedMarkerType }`,
			'bullet' === markerType &&
				markerSize &&
				'sgs-icon-list--marker-dot',
			'bullet' === markerType &&
				markerSize &&
				'center' === markerAlign &&
				'sgs-icon-list--dot-centred',
			numberDrawn && 'sgs-icon-list--number-drawn',
			'first-line' === markerAlign && 'sgs-icon-list--first-line',
			'first-line' === markerAlign &&
				! iconBackgroundColour &&
				! iconBackgroundColourHover &&
				! borderWidthIsSet( iconRingWidthBox ) &&
				'sgs-icon-list--line-icons',
			`sgs-ed-sep-${ clientId }`,
		]
			.filter( Boolean )
			.join( ' ' ),
		style: {
			...previewStyle,
			...elementPreview.root,
			gap: gapVar( gapValue ),
			...columnsPreview,
			...dotPreview,
		},
	} );

	// A typed mark's own type; IconPreview draws an emoji at 0.9 of the size it is given.
	const typedMarkType = typographyPreviewStyle(
		attributes,
		'icon',
		previewTier
	);
	const typedMarkSize = typedMarkType.fontSize;
	const iconStyle = {
		...typedMarkType,
		color: colourVar( iconColour ) || undefined,
		// Icon background circle — empty colour keeps today's output (no
		// circle); a set colour also sizes the span into a circle, matching
		// render.php's scoped rule.
		...( iconBackgroundColour ||
		iconBackgroundColourHover ||
		borderWidthIsSet( iconRingWidthBox )
			? {
					backgroundColor:
						colourVar( iconBackgroundColour ) || undefined,
					borderRadius: '50%',
					width: iconBoxSize || '26px',
					height: iconBoxSize || '26px',
			  }
			: {
					width: iconBoxSize || undefined,
					height:
						'first-line' === markerAlign
							? undefined
							: iconBoxSize || undefined,
			  } ),
		...( borderWidthIsSet( iconRingWidthBox )
			? {
					boxSizing: 'border-box',
					...sgsBorderPreview(
						{
							widthValues: iconRingWidthBox,
							colourValue: attributes.iconBoxBorderColour,
						},
						previewTier,
						undefined,
						{ fallbackColour: 'currentColor' }
					),
			  }
			: {} ),
	};
	const textStyle = {
		color: colourVar( textColour ) || undefined,
		...elementPreview.text,
	};
	const descriptionStyle = {
		color: colourVar( attributes.descriptionColour ) || undefined,
		...elementPreview.description,
	};
	// A linked row in the flex marker modes carries its link over the row's own vertical padding (render.php prints the
	// same rules), so the whole padded row is the click target. The list-item modes cover the row with a ::after on
	// the link instead, which paints nothing and so has no canvas twin.
	const linkFillsRow =
		!! itemPaddingBlock &&
		[ 'icon', 'emoji' ].includes( markerType || 'icon' );
	// The narrowest tier with a value wins, falling outwards, as the front end's media queries do.
	const itemGapValue = [ previewTier, 'tablet', 'desktop' ]
		.slice(
			'mobile' === previewTier ? 0 : 'tablet' === previewTier ? 1 : 2
		)
		.map( ( t ) => ( itemGap || {} )[ t ] )
		.find( ( v ) => 'string' === typeof v && '' !== v );
	const itemStyle = {
		...elementPreview.item,
		...( itemGapValue ? { gap: gapVar( itemGapValue ) } : {} ),
		...( itemPaddingBlock ? { paddingBlock: itemPaddingBlock } : {} ),
		...( itemPaddingInline ? { paddingInline: itemPaddingInline } : {} ),
	};

	const updateItem = ( index, updatedItem ) => {
		const updated = [ ...items ];
		updated[ index ] = updatedItem;
		setAttributes( { items: updated } );
	};

	const removeItem = ( index ) => {
		setAttributes( { items: items.filter( ( _, i ) => i !== index ) } );
	};

	const addItem = () => {
		setAttributes( {
			items: [
				...items,
				{
					iconSource: fallback.source,
					iconName: fallback.name,
					text: '',
				},
			],
		} );
	};

	// FR-36-26c: marker types other than icon/emoji render no icon span at
	// all — `bullet`/`numbered` get their marker from the list element itself
	// (CSS list-style / native <ol> numbering), `none` gets none.
	const showMarkerIcon = [ 'icon', 'emoji' ].includes( resolvedMarkerType );
	// The item's text and optional description, as render.php prints them (inside the link when the item has a url).
	const itemTextNodes = ( item ) => (
		<>
			{ item.lines ? lineNodes( item.lines ) : item.text }
			{ item.description && ' ' }
			{ item.description && (
				<span
					className="sgs-icon-list__description"
					style={ descriptionStyle }
				>
					{ item.description }
				</span>
			) }
		</>
	);
	// The item with the url its link source resolves to, as render.php resolves it before anything else.
	const withResolvedLink = ( item ) =>
		item?.linkSource
			? {
					...item,
					url: resolveLinkSource( item.linkSource, item.url ).url,
			  }
			: item;
	const listItemNodes = items.map( ( rawItem, index ) => {
		const item = withResolvedLink( rawItem );
		const resolved = resolveItemIcon( item, fallback );
		// A Site Info item prints Site Info's value and link; a blank value hides it on the site, so the canvas
		// keeps it selectable but dims it and says why.
		const siteInfoItem = usesSiteInfo( item )
			? siteInfoItemPreview(
					item,
					window.sgsBlocksData?.siteInfo,
					window.sgsBlocksData?.siteInfoHours
			  )
			: null;
		const shownItem = siteInfoItem
			? {
					...item,
					text: siteInfoItem.hidden
						? siteInfoHiddenLabel( siteInfoItem.invalid )
						: siteInfoItem.text,
					lines: siteInfoItem.hidden ? null : siteInfoItem.lines,
					url: siteInfoItem.url,
			  }
			: item;
		return (
			<li
				key={ index }
				className={
					'sgs-icon-list__item' +
					( shownItem.url ? ' sgs-icon-list__item--linked' : '' )
				}
				style={ {
					...itemStyle,
					...( siteInfoItem?.hidden ? { opacity: 0.5 } : {} ),
				} }
			>
				{ showMarkerIcon && (
					<span
						className="sgs-icon-list__icon"
						style={
							item.iconBackgroundColour
								? {
										...iconStyle,
										backgroundColor: colourVar(
											item.iconBackgroundColour
										),
										borderRadius: '50%',
										width: iconBoxSize || '26px',
										height: iconBoxSize || '26px',
								  }
								: iconStyle
						}
						aria-hidden="true"
					>
						<IconPreview
							source={ resolved.source }
							name={ resolved.name }
							size={
								'emoji' === resolved.source &&
								String( typedMarkSize || '' ).endsWith( 'px' )
									? parseFloat( typedMarkSize ) / 0.9
									: 20
							}
							gradient={ iconColourGradient }
						/>
					</span>
				) }
				<span
					className="sgs-icon-list__text"
					style={ {
						...textStyle,
						...( colourVar( shownItem.textColour )
							? { color: colourVar( shownItem.textColour ) }
							: {} ),
						...( linkFillsRow && shownItem.url
							? {
									alignSelf: 'stretch',
									display: 'flex',
									flexDirection: 'column',
							  }
							: {} ),
					} }
				>
					{ shownItem.url ? (
						<a
							href={ shownItem.url }
							style={
								linkFillsRow
									? {
											flex: '1 1 auto',
											display: 'grid',
											alignContent: 'center',
											marginBlock: `calc( -1 * ${ itemPaddingBlock } )`,
											paddingBlock: itemPaddingBlock,
									  }
									: undefined
							}
							className="sgs-icon-list__item-link"
							onClick={ ( event ) => event.preventDefault() }
							tabIndex={ -1 }
						>
							{ itemTextNodes( shownItem ) }
						</a>
					) : (
						itemTextNodes( shownItem )
					) }
				</span>
			</li>
		);
	} );

	// FR-36-26a rule 3: the `<nav>` landmark is opt-in for typed lists, and
	// NEVER offered for a url-less typed list — a list nobody can navigate
	// through is not a navigation landmark.
	const itemsHaveUrls = ( items || [] ).some( ( rawItem ) => {
		const item = withResolvedLink( rawItem );
		if ( ! usesSiteInfo( item ) ) {
			return !! item.url;
		}
		return !! siteInfoItemPreview(
			item,
			window.sgsBlocksData?.siteInfo,
			window.sgsBlocksData?.siteInfoHours
		).url;
	} );

	// FR-36-26c editor-canvas preview: heading blank = no heading element
	// (matches render.php exactly); marker types other than icon/emoji render
	// no icon span; `numbered` previews as a real <ol>.
	// A menu-bound list's actual links resolve server-side only
	// (render.php calls SGS_Nav_Menu_Source) — the `items` attribute is unused
	// in `source: menu`, so the typed-item preview would show stale/default
	// placeholder rows. Show a lightweight placeholder instead; the real links
	// render correctly on the frontend.
	let canvasPreview;
	if ( 'typed' !== resolvedSource ) {
		canvasPreview = (
			<div { ...blockProps }>
				{ ( heading || selectedMenuName ) && (
					<HeadingTag
						className="sgs-icon-list__heading"
						style={ elementPreview.heading }
					>
						<AuthoredText value={ heading || selectedMenuName } />
					</HeadingTag>
				) }
				<p style={ { opacity: 0.6, fontStyle: 'italic' } }>
					{ menuRef
						? __(
								"This list renders the selected menu's links on the frontend.",
								'sgs-blocks'
						  )
						: __(
								'Select a menu in the sidebar to populate this list.',
								'sgs-blocks'
						  ) }
				</p>
			</div>
		);
	} else if ( heading ) {
		canvasPreview = (
			<div>
				<HeadingTag
					className="sgs-icon-list__heading"
					style={ elementPreview.heading }
				>
					<AuthoredText value={ heading } />
				</HeadingTag>
				<ListTag { ...blockProps }>{ listItemNodes }</ListTag>
			</div>
		);
	} else {
		canvasPreview = <ListTag { ...blockProps }>{ listItemNodes }</ListTag>;
	}

	// How the list's links are underlined: the same rules render.php prints (includes/helpers-link-underline.php).
	const linkUnderlineCss = linkUnderlinePreviewCss(
		`.sgs-ed-sep-${ clientId }`,
		{
			mode: linkUnderline,
			thickness: linkUnderlineThickness,
			colour: linkUnderlineColour,
			colourHover: linkUnderlineColourHover,
			offset: linkUnderlineOffset,
		}
	);

	// Lines between items: the canvas mirrors render.php's item-drawn rules for the
	// previewed device (includes/helpers-separators-line-css.php).
	const separatorsCss = useSeparatorsCanvas( {
		separators,
		device: previewTier,
		name: 'sgs/icon-list',
		line: {
			item: `.sgs-ed-sep-${ clientId } > .sgs-icon-list__item`,
			direction: 'column',
			gap: gapVar( rowGapValue ),
		},
	} ).css;

	const showIconColourRow = [ 'icon', 'emoji' ].includes(
		resolvedMarkerType
	);
	const hasTypedMark =
		'emoji' === resolvedMarkerType ||
		'emoji' === defaultIconSource ||
		( items || [] ).some( ( item ) => 'emoji' === item.iconSource );

	return (
		<>
			{ /* ONE grouped, SGS-OWNED colour panel, rendered FIRST. Icon colour
         only applies when the marker renders an icon/emoji glyph; border
         colour only applies when a border style is selected — both rows are
         OMITTED (not disabled) when they don't apply. Every state links to
         the theme palette. */ }
			<SgsColourPanel
				initialOpen
				rows={ [
					fillRow( {
						key: 'background',
						label: __( 'Background colour', 'sgs-blocks' ),
						attrs: {
							base: 'backgroundColour',
							hover: 'backgroundColourHover',
							gradient: 'backgroundColourGradient',
							hoverGradient: 'backgroundColourHoverGradient',
						},
						attributes,
						setAttributes,
					} ),
					showIconColourRow && {
						key: 'icon',
						label: __( 'Icon colour', 'sgs-blocks' ),
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: iconColour,
								onChange: ( val ) =>
									setAttributes( { iconColour: val ?? '' } ),
								linked: true,
								gradientValue: iconColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										iconColourGradient: val ?? '',
									} ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: iconColourHover,
								onChange: ( val ) =>
									setAttributes( {
										iconColourHover: val ?? '',
									} ),
								linked: true,
								gradientValue: iconColourHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										iconColourHoverGradient: val ?? '',
									} ),
							},
						],
					},
					showIconColourRow &&
						fillRow( {
							key: 'icon-background',
							label: __( 'Icon background circle', 'sgs-blocks' ),
							attrs: {
								base: 'iconBackgroundColour',
								hover: 'iconBackgroundColourHover',
							},
							attributes,
							setAttributes,
						} ),
					textRow( {
						key: 'text',
						label: __( 'Text colour', 'sgs-blocks' ),
						attrs: {
							base: 'textColour',
							hover: 'textColourHover',
							gradient: 'textColourGradient',
							hoverGradient: 'textColourHoverGradient',
						},
						attributes,
						setAttributes,
					} ),
					textRow( {
						key: 'description',
						label: __( 'Description colour', 'sgs-blocks' ),
						attrs: { base: 'descriptionColour' },
						attributes,
						setAttributes,
					} ),
					// Wave 3C U-7: numbers of a numbered list (omitted otherwise).
					'numbered' === markerType &&
						textRow( {
							key: 'number',
							label: __( 'Number colour', 'sgs-blocks' ),
							attrs: { base: 'numberColour' },
							attributes,
							setAttributes,
						} ),
					// Wave 3C U-6 (M-24): the colour the other items take while one is hovered.
					textRow( {
						key: 'sibling-dim',
						label: __(
							'Dimmed items (while another is hovered)',
							'sgs-blocks'
						),
						attrs: {
							base: 'siblingDimColour',
							gradient: 'siblingDimColourGradient',
						},
						attributes,
						setAttributes,
					} ),
				] }
			/>
			<InspectorControls>
				{ /* FR-36-26c — typed items vs a bound WordPress menu. */ }
				<PanelBody
					title={ __( 'Source', 'sgs-blocks' ) }
					initialOpen={ true }
				>
					{ /* Spec 35 Part B: 2–5 short options → ToggleGroupControl, not a Select. */ }
					<ToggleGroupControl
						label={ __( 'List content', 'sgs-blocks' ) }
						value={ resolvedSource }
						isBlock
						onChange={ ( val ) => {
							const next = { source: val };
							// FR-36-26a rule 3: menu-bound defaults ON.
							if ( 'menu' === val ) {
								next.renderLandmark = true;
							}
							setAttributes( next );
						} }
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					>
						{ SOURCE_OPTIONS.map( ( opt ) => (
							<ToggleGroupControlOption
								key={ opt.value }
								value={ opt.value }
								label={ opt.label }
							/>
						) ) }
					</ToggleGroupControl>
					{ 'menu' === resolvedSource && (
						<>
							<SelectControl
								label={ __( 'Menu', 'sgs-blocks' ) }
								value={ menuRef || 0 }
								options={ menuOptions }
								onChange={ ( val ) =>
									setAttributes( {
										menuRef: Number( val ) || 0,
									} )
								}
								disabled={ isResolvingMenus }
								help={ __(
									'Manage menus in Appearance → Menus.',
									'sgs-blocks'
								) }
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							/>
							{ ! menuRef && (
								<Notice status="info" isDismissible={ false }>
									{ __(
										'Choose a menu to render its links as this list.',
										'sgs-blocks'
									) }
								</Notice>
							) }
						</>
					) }
				</PanelBody>

				{ /* FR-36-26c — the list title. Blank renders no heading element at
           all when there is also no landmark; the level is a free-text-
           validated string (no JSON `enum` — render.php validates it the
           same way, blockjson-enum-coerces-invalid-to-default). For a
           menu-bound list a blank heading falls back to the MENU'S OWN NAME
           at render time (sticky — an entered heading always overrides). */ }
				<PanelBody
					title={ __( 'Heading', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<SgsFreeTextField
						type="rich"
						label={ __( 'Heading text', 'sgs-blocks' ) }
						help={
							'menu' === resolvedSource
								? __(
										"Leave blank to use the menu's own name.",
										'sgs-blocks'
								  )
								: __(
										'Leave blank for no heading above the list.',
										'sgs-blocks'
								  )
						}
						placeholder={
							'menu' === resolvedSource ? selectedMenuName : ''
						}
						value={ heading || '' }
						onChange={ ( val ) =>
							setAttributes( { heading: val } )
						}
					/>
					{ ( heading ||
						( 'menu' === resolvedSource && selectedMenuName ) ) && (
						<>
							<SelectControl
								label={ __( 'Heading level', 'sgs-blocks' ) }
								value={ headingLevel || 'h3' }
								options={ HEADING_LEVEL_OPTIONS }
								onChange={ ( val ) =>
									setAttributes( { headingLevel: val } )
								}
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							/>
						</>
					) }
				</PanelBody>

				{ /* FR-36-26a rule 3 — opt-in <nav> landmark. Menu-bound lists are
           ALWAYS a landmark (forced on, not shown here — see the Source
           panel above); typed lists offer the toggle only once they have at
           least one item with a url, since a url-less list has nothing to
           navigate through. */ }
				{ 'typed' === resolvedSource && itemsHaveUrls && (
					<PanelBody
						title={ __( 'Navigation', 'sgs-blocks' ) }
						initialOpen={ false }
					>
						<ToggleControl
							label={ __(
								'Render as a navigation landmark',
								'sgs-blocks'
							) }
							help={ __(
								"Wraps the list in a <nav> element. Needs a heading — the heading becomes the landmark's name. Only turn this on for a genuine navigation menu; too many landmarks makes screen-reader landmark navigation noisier, not richer.",
								'sgs-blocks'
							) }
							checked={ !! renderLandmark }
							onChange={ ( val ) =>
								setAttributes( { renderLandmark: val } )
							}
							__nextHasNoMarginBottom
						/>
						{ renderLandmark && ! heading && (
							<Notice status="warning" isDismissible={ false }>
								{ __(
									'Add a heading above to name this landmark. Without one, the list renders as a plain list (not a <nav>), so it stays accessible.',
									'sgs-blocks'
								) }
							</Notice>
						) }
					</PanelBody>
				) }

				<PanelBody
					title={ __( 'Appearance', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					{ /* Spec 35 Part B: 2–5 short options → ToggleGroupControl, not a Select. */ }
					<ToggleGroupControl
						label={ __( 'Marker type', 'sgs-blocks' ) }
						help={ __(
							'Numbered renders a real ordered list, so order reaches assistive tech and search crawlers — not just CSS.',
							'sgs-blocks'
						) }
						value={ markerType || 'icon' }
						isBlock
						onChange={ ( val ) =>
							setAttributes( { markerType: val } )
						}
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					>
						{ MARKER_TYPE_OPTIONS.map( ( opt ) => (
							<ToggleGroupControlOption
								key={ opt.value }
								value={ opt.value }
								label={ opt.label }
							/>
						) ) }
					</ToggleGroupControl>
					{ 'numbered' === markerType && (
						<>
							<ToggleGroupControl
								label={ __( 'Number style', 'sgs-blocks' ) }
								value={ numberFormat || 'decimal' }
								isBlock
								onChange={ ( val ) =>
									setAttributes( {
										numberFormat: val || 'decimal',
									} )
								}
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							>
								<ToggleGroupControlOption
									value="decimal"
									label="1, 2, 3"
								/>
								<ToggleGroupControlOption
									value="decimal-leading-zero"
									label="01, 02, 03"
								/>
							</ToggleGroupControl>
							<SgsLengthControl
								scale="font-size"
								label={ __( 'Number size', 'sgs-blocks' ) }
								value={ numberFontSize || '' }
								onChange={ ( val ) =>
									setAttributes( {
										numberFontSize: val || '',
									} )
								}
								presets={ false }
							/>
							<ResponsiveOverride
								label={ __(
									'Space after the number',
									'sgs-blocks'
								) }
								value={ numberGap }
								onChange={ ( obj ) =>
									setAttributes( { numberGap: obj } )
								}
							>
								{ ( { ownValue, setOwnValue } ) => (
									<SgsLengthControl
										label={ __(
											'Space after the number',
											'sgs-blocks'
										) }
										help={ __(
											'Setting it draws the number inside the item, so the text follows the number directly.',
											'sgs-blocks'
										) }
										value={
											'string' === typeof ownValue
												? ownValue
												: ''
										}
										onChange={ ( val ) =>
											setOwnValue( val )
										}
										presets={ false }
									/>
								) }
							</ResponsiveOverride>
							<TextControl
								label={ __(
									'Mark after the number',
									'sgs-blocks'
								) }
								help={ __(
									'For example . or ). Once a space or a mark is set, leaving this empty prints the number alone.',
									'sgs-blocks'
								) }
								value={ numberSuffix || '' }
								maxLength={ 4 }
								onChange={ ( val ) =>
									setAttributes( { numberSuffix: val } )
								}
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							/>
							<TypographyControls
								attributes={ attributes }
								setAttributes={ setAttributes }
								prefix="number"
								showSize={ false }
								showStyle={ false }
								showFontFamily={ true }
								showWeight={ false }
								showLineHeight={ false }
								showLetterSpacing={ false }
								showTransform={ false }
							/>
							<SelectControl
								label={ __( 'Number weight', 'sgs-blocks' ) }
								value={ numberFontWeight || '' }
								options={ [
									{
										value: '',
										label: __( 'Default', 'sgs-blocks' ),
									},
									{
										value: '400',
										label: __(
											'Regular (400)',
											'sgs-blocks'
										),
									},
									{
										value: '500',
										label: __(
											'Medium (500)',
											'sgs-blocks'
										),
									},
									{
										value: '600',
										label: __(
											'Semibold (600)',
											'sgs-blocks'
										),
									},
									{
										value: '700',
										label: __( 'Bold (700)', 'sgs-blocks' ),
									},
									{
										value: '800',
										label: __(
											'Extra bold (800)',
											'sgs-blocks'
										),
									},
								] }
								onChange={ ( val ) =>
									setAttributes( { numberFontWeight: val } )
								}
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							/>
						</>
					) }
					{ [ 'icon', 'emoji' ].includes( markerType || 'icon' ) && (
						<IconPicker
							label={ __( 'Default icon', 'sgs-blocks' ) }
							value={ fallback }
							sources={ ICON_LIST_SOURCES }
							onChange={ ( {
								source: iconSource,
								name: iconName,
							} ) =>
								setAttributes( {
									defaultIconSource: iconSource,
									icon: iconName,
								} )
							}
						/>
					) }
					{ 'bullet' === markerType && (
						<>
							<SgsLengthControl
								scale="font-size"
								label={ __( 'Dot size', 'sgs-blocks' ) }
								help={ __(
									'Diameter of a round dot drawn in the icon colour. Empty keeps the browser disc.',
									'sgs-blocks'
								) }
								value={ markerSize || '' }
								onChange={ ( val ) =>
									setAttributes( { markerSize: val || '' } )
								}
								presets={ false }
							/>
							{ !! markerSize && (
								<SgsLengthControl
									label={ __(
										'Text offset from the dot',
										'sgs-blocks'
									) }
									help={ __(
										'Distance from the list edge to where the text starts. Empty uses 1.25em.',
										'sgs-blocks'
									) }
									value={ markerOffset || '' }
									onChange={ ( val ) =>
										setAttributes( {
											markerOffset: val || '',
										} )
									}
									presets={ false }
								/>
							) }
						</>
					) }
					{ ! [ 'none', 'numbered' ].includes( resolvedMarkerType ) && (
						<SelectControl
							__next40pxDefaultSize
							label={ __(
								'Marker position in the row',
								'sgs-blocks'
							) }
							value={ markerAlign || '' }
							options={ [
								{
									label:
										'bullet' === resolvedMarkerType
											? __(
													'As standard (a round dot sits level with the first line)',
													'sgs-blocks'
											  )
											: __(
													'Middle of the item',
													'sgs-blocks'
											  ),
									value: '',
								},
								...( 'bullet' === resolvedMarkerType &&
								markerSize
									? [
											{
												label: __(
													'Middle of the whole row',
													'sgs-blocks'
												),
												value: 'center',
											},
									  ]
									: [] ),
								{
									label: __(
										'With the first line, item at the top',
										'sgs-blocks'
									),
									value: 'first-line',
								},
							] }
							onChange={ ( val ) =>
								setAttributes( { markerAlign: val } )
							}
							__nextHasNoMarginBottom
						/>
					) }
					<ResponsiveOverride
						label={ __( 'List columns', 'sgs-blocks' ) }
						value={ listColumns }
						onChange={ ( obj ) =>
							setAttributes( { listColumns: obj } )
						}
					>
						{ ( { ownValue, setOwnValue } ) => (
							<SelectControl
								label={ __( 'List columns', 'sgs-blocks' ) }
								value={
									'string' === typeof ownValue ||
									'number' === typeof ownValue
										? String( ownValue )
										: ''
								}
								options={ [
									{
										label: __( 'Inherit', 'sgs-blocks' ),
										value: '',
									},
									...[
										1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
									].map( ( n ) => ( {
										label: String( n ),
										value: String( n ),
									} ) ),
								] }
								onChange={ ( val ) =>
									setOwnValue(
										val ? parseInt( val, 10 ) : ''
									)
								}
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							/>
						) }
					</ResponsiveOverride>
					<SelectControl
						label={ __( 'Icon size', 'sgs-blocks' ) }
						value={ iconSize }
						options={ ICON_SIZE_OPTIONS }
						onChange={ ( val ) =>
							setAttributes( { iconSize: val } )
						}
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					{ showIconColourRow && (
						<SgsBorderControl
							label={ __(
								'Icon circle ring width',
								'sgs-blocks'
							) }
							widthValues={ iconRingWidthBox }
							onWidthChange={ ( next ) =>
								setAttributes( { iconBoxBorderWidth: next } )
							}
							colourLabel={ __(
								'Icon circle ring',
								'sgs-blocks'
							) }
							colourValue={ attributes.iconBoxBorderColour }
							onColourChange={ ( val ) =>
								setAttributes( {
									iconBoxBorderColour: val ?? '',
								} )
							}
							colourHoverValue={
								attributes.iconBoxBorderColourHover
							}
							onColourHoverChange={ ( val ) =>
								setAttributes( {
									iconBoxBorderColourHover: val ?? '',
								} )
							}
							colourLinked={ true }
							contrastAgainst={ iconRingContrastAgainst }
							styleOptions={ ALL_BORDER_STYLES }
						/>
					) }
					{ showIconColourRow && (
						<SgsLengthControl
							label={ __( 'Icon box size', 'sgs-blocks' ) }
							help={ __(
								'Width and height of the box round the icon, or of its circle when it has a background or ring. Empty uses the icon size preset (26px for a circle).',
								'sgs-blocks'
							) }
							value={ iconBoxSize || '' }
							onChange={ ( val ) =>
								setAttributes( { iconBoxSize: val || '' } )
							}
							presets={ false }
						/>
					) }
					{ showIconColourRow && hasTypedMark && (
						<BaseControl
							id="sgs-icon-list-typed-mark"
							label={ __( 'Typed mark', 'sgs-blocks' ) }
							help={ __(
								'The type of a mark typed as text, such as a tick or an emoji. Empty takes the item text’s own.',
								'sgs-blocks'
							) }
							__nextHasNoMarginBottom
						>
							<TypographyControls
								attributes={ attributes }
								setAttributes={ setAttributes }
								prefix="icon"
							/>
						</BaseControl>
					) }
					<ResponsiveOverride
						label={ __( 'Spacing', 'sgs-blocks' ) }
						value={ gap }
						onChange={ ( obj ) => setAttributes( { gap: obj } ) }
					>
						{ ( {
							ownValue,
							effectiveValue,
							inherited,
							setOwnValue,
						} ) => (
							<SgsGapControl
								presets
								value={
									'string' === typeof ownValue ? ownValue : ''
								}
								placeholder={ inherited ? effectiveValue : '' }
								onChange={ setOwnValue }
							/>
						) }
					</ResponsiveOverride>
					<ResponsiveOverride
						label={ __( 'Icon to text gap', 'sgs-blocks' ) }
						value={ itemGap }
						onChange={ ( obj ) =>
							setAttributes( { itemGap: obj } )
						}
					>
						{ ( { ownValue, setOwnValue } ) => (
							<SgsLengthControl
								presets
								label={ __( 'Icon to text gap', 'sgs-blocks' ) }
								value={
									'string' === typeof ownValue ? ownValue : ''
								}
								onChange={ ( val ) => setOwnValue( val ) }
							/>
						) }
					</ResponsiveOverride>
					<SeparatorsPanel
						bare
						label={ __( 'Lines between items', 'sgs-blocks' ) }
						attributes={ attributes }
						setAttributes={ setAttributes }
					/>
				</PanelBody>
			</InspectorControls>

			{ /* ── Styles tab ─────────────────────────────────────────────── */ }
			<InspectorControls group="styles">
				{ 'typed' === resolvedSource && (
					<PanelBody
						initialOpen={ false }
						title={ __( 'Items', 'sgs-blocks' ) }
					>
						{ items.map( ( item, index ) => (
							<ItemEditor
								key={ index }
								item={ item }
								fallback={ fallback }
								onChange={ ( updated ) =>
									updateItem( index, updated )
								}
								onRemove={ () => removeItem( index ) }
							/>
						) ) }
						<Button variant="secondary" onClick={ addItem }>
							{ __( 'Add item', 'sgs-blocks' ) }
						</Button>
					</PanelBody>
				) }

				<PanelBody
					title={ __( 'Text Styling', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<TypographyControls
						attributes={ attributes }
						setAttributes={ setAttributes }
						targets={ [
							{
								key: 'heading',
								label: __( 'Heading', 'sgs-blocks' ),
								prefix: 'heading',
								fontSizePresets: true,
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showLetterSpacing: true,
								showTextAlign: true,
								showTextWrap: true,
								showTextStroke: true,
								showTextColumns: true,
								showWritingMode: true,
							},
							{
								key: 'item',
								label: __( 'Item text (row)', 'sgs-blocks' ),
								prefix: 'item',
								fontSizePresets: true,
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showLetterSpacing: true,
								showTextAlign: true,
								showTextWrap: true,
								showTextStroke: true,
								showTextColumns: true,
								showWritingMode: true,
							},
							{
								key: 'text',
								label: __( 'Item text (span)', 'sgs-blocks' ),
								prefix: 'textEl',
								fontSizePresets: true,
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showLetterSpacing: true,
								showTextAlign: true,
								showTextWrap: true,
								showTextStroke: true,
								showTextColumns: true,
								showWritingMode: true,
							},
							{
								key: 'description',
								label: __( 'Item description', 'sgs-blocks' ),
								prefix: 'description',
								fontSizePresets: true,
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showLetterSpacing: true,
								showTextAlign: true,
								showTextWrap: true,
								showTextStroke: true,
								showTextColumns: true,
								showWritingMode: true,
							},
						] }
					/>
				</PanelBody>

				{ /* The canvas shows each linked item as a link and previews this setting
           on it (linkUnderlinePreviewCss), as render.php prints it. */ }
				<PanelBody
					title={ __( 'Links', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<LinkUnderlineControl
						mode={ linkUnderline }
						thickness={ linkUnderlineThickness }
						colour={ linkUnderlineColour }
						colourHover={ linkUnderlineColourHover }
						offset={ linkUnderlineOffset }
						onModeChange={ ( val ) =>
							setAttributes( { linkUnderline: val } )
						}
						onThicknessChange={ ( val ) =>
							setAttributes( { linkUnderlineThickness: val } )
						}
						onColourChange={ ( val ) =>
							setAttributes( { linkUnderlineColour: val } )
						}
						onColourHoverChange={ ( val ) =>
							setAttributes( { linkUnderlineColourHover: val } )
						}
						onOffsetChange={ ( val ) =>
							setAttributes( { linkUnderlineOffset: val } )
						}
					/>
				</PanelBody>

				{ /* padding/margin are each a single block-owned tier-object attr
           { desktop, tablet, mobile }, written via ResponsiveOverride +
           SgsBoxControl; read directly by this block's render.php. */ }
				<PanelBody
					title={ __( 'Item spacing', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<SgsLengthControl
						label={ __( 'Item vertical padding', 'sgs-blocks' ) }
						help={ __(
							'Top and bottom padding inside each item row — useful breathing room on a divided list.',
							'sgs-blocks'
						) }
						value={ itemPaddingBlock || '' }
						onChange={ ( val ) =>
							setAttributes( { itemPaddingBlock: val || '' } )
						}
						presets={ false }
					/>
					<SgsLengthControl
						label={ __( 'Item horizontal padding', 'sgs-blocks' ) }
						help={ __(
							'Left and right padding inside each item row. Leave empty to keep the padding the surrounding block sets, for example a mega panel preset.',
							'sgs-blocks'
						) }
						value={ itemPaddingInline || '' }
						onChange={ ( val ) =>
							setAttributes( { itemPaddingInline: val || '' } )
						}
						presets={ false }
					/>
				</PanelBody>
				<ResponsiveBoxControls
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>

				{ /* Box-object interface contract §1/§5: borderWidth is an SGS custom
           object attr (base only, no tiers); border-radius routes to WP-native
           style.border.radius + SGS tier objects (skip-serialised → scoped). */ }
				<PanelBody
					title={ __( 'Border', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					{ /* One composite Width/Style/Colour row, mirroring native's
              BorderBoxControl layout, mounted unconditionally. Picking "none"
              still paints nothing — CSS suppresses a border with no style — so
              every control stays reachable and a client can always find the
              control to switch a border back on.
              Border radius stays WP-native, below. */ }
					<SgsBorderControl
						styleOptions={ ALL_BORDER_STYLES }
						colourHoverValue={ borderColourHover }
						onColourHoverChange={ ( val ) =>
							setAttributes( { borderColourHover: val ?? '' } )
						}
						colourHoverGradientValue={ borderColourHoverGradient }
						onColourHoverGradientChange={ ( val ) =>
							setAttributes( {
								borderColourHoverGradient: val ?? '',
							} )
						}
						widthValues={ borderWidth ?? {} }
						onWidthChange={ ( next ) =>
							setAttributes( { borderWidth: next } )
						}
						widthPresets={ [ '10', '20', '30' ] }
						styleValue={ borderStyle }
						onStyleChange={ ( val ) =>
							setAttributes( { borderStyle: val } )
						}
						colourLabel={ __( 'Border colour', 'sgs-blocks' ) }
						colourValue={ borderColour }
						onColourChange={ ( val ) =>
							setAttributes( { borderColour: val ?? '' } )
						}
						colourGradientValue={ borderColourGradient }
						onColourGradientChange={ ( val ) =>
							setAttributes( { borderColourGradient: val ?? '' } )
						}
						colourLinked={ true }
						contrastAgainst={ iconListContrastAgainst }
						radiusValues={ {
							base: attributes.borderRadius?.desktop ?? {},
							tablet: attributes.borderRadius?.tablet ?? {},
							mobile: attributes.borderRadius?.mobile ?? {},
						} }
						onRadiusChange={ ( tier, next ) => {
							const key = tier === 'base' ? 'desktop' : tier;
							setAttributes( {
								borderRadius: {
									...attributes.borderRadius,
									[ key ]: next,
								},
							} );
						} }
					/>
				</PanelBody>

				<ItemEffectsPanel
					showTextShift
					itemTextShiftHover={ itemTextShiftHover }
					siblingDimOpacity={ siblingDimOpacity }
					labelRoll={ labelRoll }
					itemMotionDuration={ itemMotionDuration }
					itemMotionEasing={ itemMotionEasing }
					itemMotionEasingCustom={ itemMotionEasingCustom }
					setAttributes={ setAttributes }
				/>
			</InspectorControls>

			{ separatorsCss && <style>{ separatorsCss }</style> }
			{ linkUnderlineCss && <style>{ linkUnderlineCss }</style> }
			{ canvasPreview }
		</>
	);
}
