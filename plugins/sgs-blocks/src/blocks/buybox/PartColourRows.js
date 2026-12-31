/**
 * The buy box's part colour rows (part-colours.php) for the block's one
 * SgsColourPanel. Each row has Normal and Hover.
 */
import { __ } from '@wordpress/i18n';
import { fillRow, textRow } from '../../components';

/**
 * @param {Object}   props               Props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Setter.
 * @return {Array} Colour rows.
 */
export function partColourRows( { attributes, setAttributes } ) {
	const layout = attributes.buyboxLayout || 'standard';
	// Each entry names its attributes in full, so a search for one finds its control.
	const guided = [
		[
			textRow,
			__( 'Question heading', 'sgs-blocks' ),
			{ base: 'guidedGroupTitleColour', hover: 'guidedGroupTitleColourHover' },
		],
		[
			fillRow,
			__( 'Back button fill', 'sgs-blocks' ),
			{ base: 'guidedBackBackgroundColour', hover: 'guidedBackBackgroundColourHover' },
		],
		[
			textRow,
			__( 'Back button text', 'sgs-blocks' ),
			{ base: 'guidedBackTextColour', hover: 'guidedBackTextColourHover' },
		],
		[
			fillRow,
			__( 'Back button border', 'sgs-blocks' ),
			{ base: 'guidedBackBorderColour', hover: 'guidedBackBorderColourHover' },
		],
		[
			fillRow,
			__( 'Next button fill', 'sgs-blocks' ),
			{ base: 'guidedNextBackgroundColour', hover: 'guidedNextBackgroundColourHover' },
		],
		[
			textRow,
			__( 'Next button text', 'sgs-blocks' ),
			{ base: 'guidedNextTextColour', hover: 'guidedNextTextColourHover' },
		],
	];
	// Only with the control switched on (showQuantity).
	const quantity = [
		[
			fillRow,
			__( 'Quantity control fill', 'sgs-blocks' ),
			{ base: 'quantityBg', hover: 'quantityBgHover' },
		],
		[
			textRow,
			__( 'Quantity control text', 'sgs-blocks' ),
			{ base: 'quantityColour', hover: 'quantityColourHover' },
		],
	];
	const pick = [
		[
			textRow,
			__( 'Price per item line', 'sgs-blocks' ),
			{ base: 'pickPerUnitColour', hover: 'pickPerUnitColourHover' },
		],
		[
			fillRow,
			__( 'Plus and minus fill', 'sgs-blocks' ),
			{ base: 'pickStepBackgroundColour', hover: 'pickStepBackgroundColourHover' },
		],
		[
			textRow,
			__( 'Plus and minus sign', 'sgs-blocks' ),
			{ base: 'pickStepTextColour', hover: 'pickStepTextColourHover' },
		],
		[
			fillRow,
			__( 'Plus and minus border', 'sgs-blocks' ),
			{ base: 'pickStepBorderColour', hover: 'pickStepBorderColourHover' },
		],
		[
			fillRow,
			__( 'Undo button fill', 'sgs-blocks' ),
			{ base: 'pickUndoBackgroundColour', hover: 'pickUndoBackgroundColourHover' },
		],
		[
			textRow,
			__( 'Undo button text', 'sgs-blocks' ),
			{ base: 'pickUndoTextColour', hover: 'pickUndoTextColourHover' },
		],
		[
			fillRow,
			__( 'Undo button border', 'sgs-blocks' ),
			{ base: 'pickUndoBorderColour', hover: 'pickUndoBorderColourHover' },
		],
	];
	const always = [
		[
			fillRow,
			__( 'Saving badge fill', 'sgs-blocks' ),
			{ base: 'savingBadgeBackgroundColour', hover: 'savingBadgeBackgroundColourHover' },
		],
		[
			textRow,
			__( 'Saving badge text', 'sgs-blocks' ),
			{ base: 'savingBadgeTextColour', hover: 'savingBadgeTextColourHover' },
		],
		[
			fillRow,
			__( 'Thumbnail fill', 'sgs-blocks' ),
			{ base: 'galleryThumbBackgroundColour', hover: 'galleryThumbBackgroundColourHover', current: 'galleryThumbBackgroundColourCurrent' },
		],
		[
			fillRow,
			__( 'Price ladder band', 'sgs-blocks' ),
			{ base: 'valueLadderBackgroundColour', hover: 'valueLadderBackgroundColourHover' },
		],
		[
			fillRow,
			__( 'Price ladder top line', 'sgs-blocks' ),
			{ base: 'valueLadderBorderColour', hover: 'valueLadderBorderColourHover' },
		],
		[
			fillRow,
			__( 'Notify-me box fill', 'sgs-blocks' ),
			{ base: 'notifyBackgroundColour', hover: 'notifyBackgroundColourHover' },
		],
		[
			fillRow,
			__( 'Notify-me box border', 'sgs-blocks' ),
			{ base: 'notifyBorderColour', hover: 'notifyBorderColourHover' },
		],
		[
			fillRow,
			__( 'Notify-me field fill', 'sgs-blocks' ),
			{ base: 'notifyInputBackgroundColour', hover: 'notifyInputBackgroundColourHover' },
		],
		[
			textRow,
			__( 'Notify-me field text', 'sgs-blocks' ),
			{ base: 'notifyInputColour', hover: 'notifyInputColourHover' },
		],
		[
			fillRow,
			__( 'Notify-me field border', 'sgs-blocks' ),
			{ base: 'notifyInputBorderColour', hover: 'notifyInputBorderColourHover' },
		],
		[
			fillRow,
			__( 'Note field fill', 'sgs-blocks' ),
			{ base: 'noteInputBackgroundColour', hover: 'noteInputBackgroundColourHover' },
		],
		[
			textRow,
			__( 'Note field text', 'sgs-blocks' ),
			{ base: 'noteInputColour', hover: 'noteInputColourHover' },
		],
		[
			fillRow,
			__( 'Note field border', 'sgs-blocks' ),
			{ base: 'noteInputBorderColour', hover: 'noteInputBorderColourHover' },
		],
	];

	return [
		...always,
		...( attributes.showQuantity ? quantity : [] ),
		...( 'guided' === layout ? guided : [] ),
		...( 'configurator' === layout ? pick : [] ),
	].map( ( [ build, label, attrs ] ) =>
		build( { key: attrs.base, label, attrs, attributes, setAttributes } )
	);
}
