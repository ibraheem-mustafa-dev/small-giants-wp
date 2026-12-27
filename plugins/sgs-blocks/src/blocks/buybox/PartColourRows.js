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
	const row = ( build, name, label, extra = {} ) =>
		build( {
			key: name,
			label,
			attrs: { base: name, hover: `${ name }Hover`, ...extra },
			attributes,
			setAttributes,
		} );

	const layout = attributes.buyboxLayout || 'standard';
	const guided =
		'guided' === layout
			? [
					row( textRow, 'guidedGroupTitleColour', __( 'Question heading', 'sgs-blocks' ) ),
					row( fillRow, 'guidedBackBackgroundColour', __( 'Back button fill', 'sgs-blocks' ) ),
					row( textRow, 'guidedBackTextColour', __( 'Back button text', 'sgs-blocks' ) ),
					row( fillRow, 'guidedBackBorderColour', __( 'Back button border', 'sgs-blocks' ) ),
					row( fillRow, 'guidedNextBackgroundColour', __( 'Next button fill', 'sgs-blocks' ) ),
					row( textRow, 'guidedNextTextColour', __( 'Next button text', 'sgs-blocks' ) ),
			  ]
			: [];
	const pick =
		'configurator' === layout
			? [
					row( textRow, 'pickPerUnitColour', __( 'Price per item line', 'sgs-blocks' ) ),
					row( fillRow, 'pickStepBackgroundColour', __( 'Plus and minus fill', 'sgs-blocks' ) ),
					row( textRow, 'pickStepTextColour', __( 'Plus and minus sign', 'sgs-blocks' ) ),
					row( fillRow, 'pickStepBorderColour', __( 'Plus and minus border', 'sgs-blocks' ) ),
					row( fillRow, 'pickUndoBackgroundColour', __( 'Undo button fill', 'sgs-blocks' ) ),
					row( textRow, 'pickUndoTextColour', __( 'Undo button text', 'sgs-blocks' ) ),
					row( fillRow, 'pickUndoBorderColour', __( 'Undo button border', 'sgs-blocks' ) ),
			  ]
			: [];

	return [
		row( fillRow, 'savingBadgeBackgroundColour', __( 'Saving badge fill', 'sgs-blocks' ) ),
		row( textRow, 'savingBadgeTextColour', __( 'Saving badge text', 'sgs-blocks' ) ),
		row( fillRow, 'galleryThumbBackgroundColour', __( 'Thumbnail fill', 'sgs-blocks' ), {
			current: 'galleryThumbBackgroundColourCurrent',
		} ),
		row( fillRow, 'valueLadderBackgroundColour', __( 'Price ladder band', 'sgs-blocks' ) ),
		row( fillRow, 'valueLadderBorderColour', __( 'Price ladder top line', 'sgs-blocks' ) ),
		row( fillRow, 'notifyBackgroundColour', __( 'Notify-me box fill', 'sgs-blocks' ) ),
		row( fillRow, 'notifyBorderColour', __( 'Notify-me box border', 'sgs-blocks' ) ),
		row( fillRow, 'notifyInputBackgroundColour', __( 'Notify-me field fill', 'sgs-blocks' ) ),
		row( textRow, 'notifyInputColour', __( 'Notify-me field text', 'sgs-blocks' ) ),
		row( fillRow, 'notifyInputBorderColour', __( 'Notify-me field border', 'sgs-blocks' ) ),
		row( fillRow, 'noteInputBackgroundColour', __( 'Note field fill', 'sgs-blocks' ) ),
		row( textRow, 'noteInputColour', __( 'Note field text', 'sgs-blocks' ) ),
		row( fillRow, 'noteInputBorderColour', __( 'Note field border', 'sgs-blocks' ) ),
		...guided,
		...pick,
	];
}
