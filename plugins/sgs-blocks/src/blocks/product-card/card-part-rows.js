/**
 * Colour rows for sgs/product-card's card parts that the main colour list in
 * edit.js doesn't build: the RRP colour, the
 * photo's fill, the no-photo label, the colour dots' ring and the wishlist
 * heart's ring.
 * Both apply in typed and bound modes (includes/product-card-card-parts.php
 * emits them from the shared, pre-branch section of render.php).
 */
import { __ } from '@wordpress/i18n';
import { fillRow, textRow } from '../../components';

/**
 * @param {Object}   attributes    Block attributes.
 * @param {Function} setAttributes Attribute setter.
 * @return {Object[]} SgsColourPanel rows.
 */
export function cardPartColourRows( attributes, setAttributes ) {
	const {
		rrpColour,
		noImageLabelColour,
		swatchBorderColour,
		swatchBorderColourHover,
		swatchMoreBorderColour,
		swatchMoreBorderColourHover,
		wishlistBorderColour,
		wishlistBorderColourHover,
	} = attributes;
	const statesRow = ( key, label, names, third ) => ( {
		key,
		label,
		states: [
			[ 'normal', __( 'Normal', 'sgs-blocks' ), names[ 0 ] ],
			[ 'hover', __( 'Hover', 'sgs-blocks' ), names[ 1 ] ],
			[ 'current', third, names[ 2 ] ],
		].map( ( [ stateKey, stateLabel, attr ] ) => ( {
			key: stateKey,
			label: stateLabel,
			value: attributes[ attr ],
			onChange: ( val ) => setAttributes( { [ attr ]: val ?? '' } ),
			linked: true,
		} ) ),
	} );

	return [
		{
			key: 'rrp',
			label: __( 'RRP colour', 'sgs-blocks' ),
			states: [
				{
					key: 'normal',
					label: __( 'Normal', 'sgs-blocks' ),
					value: rrpColour,
					onChange: ( val ) =>
						setAttributes( { rrpColour: val ?? '' } ),
					linked: true,
				},
			],
		},
		{
			key: 'noImageLabel',
			label: __( 'No-photo label colour', 'sgs-blocks' ),
			states: [
				{
					key: 'normal',
					label: __( 'Normal', 'sgs-blocks' ),
					value: noImageLabelColour,
					onChange: ( val ) =>
						setAttributes( { noImageLabelColour: val ?? '' } ),
					linked: true,
				},
			],
		},
		{
			key: 'swatchBorder',
			label: __( 'Colour dot ring colour', 'sgs-blocks' ),
			states: [
				{
					key: 'normal',
					label: __( 'Normal', 'sgs-blocks' ),
					value: swatchBorderColour,
					onChange: ( val ) =>
						setAttributes( { swatchBorderColour: val ?? '' } ),
					linked: true,
				},
				{
					key: 'hover',
					label: __( 'Hover', 'sgs-blocks' ),
					value: swatchBorderColourHover,
					onChange: ( val ) =>
						setAttributes( { swatchBorderColourHover: val ?? '' } ),
					linked: true,
				},
			],
		},
		{
			key: 'swatchMoreBorder',
			label: __( 'Colour count chip ring colour', 'sgs-blocks' ),
			states: [
				{
					key: 'normal',
					label: __( 'Normal', 'sgs-blocks' ),
					value: swatchMoreBorderColour,
					onChange: ( val ) =>
						setAttributes( { swatchMoreBorderColour: val ?? '' } ),
					linked: true,
				},
				{
					key: 'hover',
					label: __( 'Hover', 'sgs-blocks' ),
					value: swatchMoreBorderColourHover,
					onChange: ( val ) =>
						setAttributes( {
							swatchMoreBorderColourHover: val ?? '',
						} ),
					linked: true,
				},
			],
		},
		{
			key: 'wishlistBorder',
			label: __( 'Wishlist heart ring colour', 'sgs-blocks' ),
			states: [
				{
					key: 'normal',
					label: __( 'Normal', 'sgs-blocks' ),
					value: wishlistBorderColour,
					onChange: ( val ) =>
						setAttributes( { wishlistBorderColour: val ?? '' } ),
					linked: true,
				},
				{
					key: 'hover',
					label: __( 'Hover', 'sgs-blocks' ),
					value: wishlistBorderColourHover,
					onChange: ( val ) =>
						setAttributes( {
							wishlistBorderColourHover: val ?? '',
						} ),
					linked: true,
				},
			],
		},
		statesRow(
			'wishlistFill',
			__( 'Wishlist heart fill', 'sgs-blocks' ),
			[
				'wishlistBackgroundColour',
				'wishlistBackgroundColourHover',
				'wishlistBackgroundColourSaved',
			],
			__( 'Saved', 'sgs-blocks' )
		),
		statesRow(
			'wishlistIcon',
			__( 'Wishlist heart icon colour', 'sgs-blocks' ),
			[
				'wishlistIconColour',
				'wishlistIconColourHover',
				'wishlistIconColourSaved',
			],
			__( 'Saved', 'sgs-blocks' )
		),
		fillRow( {
			key: 'thumbsFill',
			label: __( 'Thumbnail strip fill', 'sgs-blocks' ),
			attrs: { base: 'thumbsBackgroundColour', hover: 'thumbsBackgroundColourHover' },
			attributes,
			setAttributes,
		} ),
		fillRow( {
			key: 'thumbsLine',
			label: __( 'Thumbnail strip line colour', 'sgs-blocks' ),
			attrs: { base: 'thumbsBorderColour', hover: 'thumbsBorderColourHover' },
			attributes,
			setAttributes,
		} ),
		fillRow( {
			key: 'valueLadderFill',
			label: __( 'Value ladder fill', 'sgs-blocks' ),
			attrs: { base: 'valueLadderBackgroundColour', hover: 'valueLadderBackgroundColourHover' },
			attributes,
			setAttributes,
		} ),
		fillRow( {
			key: 'valueLadderLine',
			label: __( 'Value ladder line colour', 'sgs-blocks' ),
			attrs: { base: 'valueLadderBorderColour', hover: 'valueLadderBorderColourHover' },
			attributes,
			setAttributes,
		} ),
		textRow( {
			key: 'swatchMoreText',
			label: __( 'Colour count chip text', 'sgs-blocks' ),
			attrs: { base: 'swatchMoreColour', hover: 'swatchMoreColourHover' },
			attributes,
			setAttributes,
		} ),
		textRow( {
			key: 'ratingEmptyText',
			label: __( 'No-reviews line text', 'sgs-blocks' ),
			attrs: { base: 'ratingEmptyColour', hover: 'ratingEmptyColourHover' },
			attributes,
			setAttributes,
		} ),
	];
}
