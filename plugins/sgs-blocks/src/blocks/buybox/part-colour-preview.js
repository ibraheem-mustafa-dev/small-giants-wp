/**
 * The editor canvas copy of part-colours.php, scoped to one block instance.
 * Every setting is empty by default, and an empty one adds nothing.
 */

/**
 * @param {Object}   attributes Block attributes.
 * @param {string}   root       The instance's own selector.
 * @param {Function} colourOf   Stored colour to safe CSS colour, or ''.
 * @return {string} CSS text.
 */
export function partColourPreviewCss( attributes, root, colourOf ) {
	// [ selector, state suffix, CSS property, stored value ], in part-colours.php's order.
	const rules = [
		[ '.sgs-buybox__saving-badge', '', 'background-color', attributes.savingBadgeBackgroundColour ],
		[ '.sgs-buybox__saving-badge', ':hover', 'background-color', attributes.savingBadgeBackgroundColourHover ],
		[ '.sgs-buybox__saving-badge', '', 'color', attributes.savingBadgeTextColour ],
		[ '.sgs-buybox__saving-badge', ':hover', 'color', attributes.savingBadgeTextColourHover ],
		[ '.sgs-buybox-guided__group-title', '', 'color', attributes.guidedGroupTitleColour ],
		[ '.sgs-buybox-guided__group-title', ':hover', 'color', attributes.guidedGroupTitleColourHover ],
		[ '.buybox__value-ladder', '', 'background-color', attributes.valueLadderBackgroundColour ],
		[ '.buybox__value-ladder', ':hover', 'background-color', attributes.valueLadderBackgroundColourHover ],
		[ '.buybox__value-ladder', '', 'border-color', attributes.valueLadderBorderColour ],
		[ '.buybox__value-ladder', ':hover', 'border-color', attributes.valueLadderBorderColourHover ],
		[ '.sgs-buybox__notify', '', 'background-color', attributes.notifyBackgroundColour ],
		[ '.sgs-buybox__notify', ':hover', 'background-color', attributes.notifyBackgroundColourHover ],
		[ '.sgs-buybox__notify', '', 'border-color', attributes.notifyBorderColour ],
		[ '.sgs-buybox__notify', ':hover', 'border-color', attributes.notifyBorderColourHover ],
		[ '.sgs-buybox-pick__per-unit', '', 'color', attributes.pickPerUnitColour ],
		[ '.sgs-buybox-pick__per-unit', ':hover', 'color', attributes.pickPerUnitColourHover ],
		[ '.sgs-buybox-pick__step', '', 'background-color', attributes.pickStepBackgroundColour ],
		[ '.sgs-buybox-pick__step', ':hover', 'background-color', attributes.pickStepBackgroundColourHover ],
		[ '.sgs-buybox-pick__step', '', 'color', attributes.pickStepTextColour ],
		[ '.sgs-buybox-pick__step', ':hover', 'color', attributes.pickStepTextColourHover ],
		[ '.sgs-buybox-pick__step', '', 'border-color', attributes.pickStepBorderColour ],
		[ '.sgs-buybox-pick__step', ':hover', 'border-color', attributes.pickStepBorderColourHover ],
		[ '.sgs-buybox-pick__undo', '', 'background-color', attributes.pickUndoBackgroundColour ],
		[ '.sgs-buybox-pick__undo', ':hover', 'background-color', attributes.pickUndoBackgroundColourHover ],
		[ '.sgs-buybox-pick__undo', '', 'color', attributes.pickUndoTextColour ],
		[ '.sgs-buybox-pick__undo', ':hover', 'color', attributes.pickUndoTextColourHover ],
		[ '.sgs-buybox-pick__undo', '', 'border-color', attributes.pickUndoBorderColour ],
		[ '.sgs-buybox-pick__undo', ':hover', 'border-color', attributes.pickUndoBorderColourHover ],
		[ '.sgs-buybox-guided__nav-btn--back', '', 'background-color', attributes.guidedBackBackgroundColour ],
		[ '.sgs-buybox-guided__nav-btn--back', ':hover', 'background-color', attributes.guidedBackBackgroundColourHover ],
		[ '.sgs-buybox-guided__nav-btn--back', '', 'color', attributes.guidedBackTextColour ],
		[ '.sgs-buybox-guided__nav-btn--back', ':hover', 'color', attributes.guidedBackTextColourHover ],
		[ '.sgs-buybox-guided__nav-btn--back', '', 'border-color', attributes.guidedBackBorderColour ],
		[ '.sgs-buybox-guided__nav-btn--back', ':hover', 'border-color', attributes.guidedBackBorderColourHover ],
		[ '.sgs-buybox-guided__nav-btn--next', '', 'background-color', attributes.guidedNextBackgroundColour ],
		[ '.sgs-buybox-guided__nav-btn--next', ':hover', 'background-color', attributes.guidedNextBackgroundColourHover ],
		[ '.sgs-buybox-guided__nav-btn--next', '', 'color', attributes.guidedNextTextColour ],
		[ '.sgs-buybox-guided__nav-btn--next', ':hover', 'color', attributes.guidedNextTextColourHover ],
		[ '.product-card__thumb', '', 'background-color', attributes.galleryThumbBackgroundColour ],
		[ '.product-card__thumb', ':hover', 'background-color', attributes.galleryThumbBackgroundColourHover ],
		[ '.product-card__thumb', '[aria-current="true"]', 'background-color', attributes.galleryThumbBackgroundColourCurrent ],
		[ '.sgs-buybox__notify-email', '', '--sgs-buybox-notify-input-bg', attributes.notifyInputBackgroundColour ],
		[ '.sgs-buybox__notify-email', ':hover', '--sgs-buybox-notify-input-bg', attributes.notifyInputBackgroundColourHover ],
		[ '.sgs-buybox__notify-email', '', '--sgs-buybox-notify-input-border', attributes.notifyInputBorderColour ],
		[ '.sgs-buybox__notify-email', ':hover', '--sgs-buybox-notify-input-border', attributes.notifyInputBorderColourHover ],
		[ '.sgs-buybox__notify-email', '', '--sgs-buybox-notify-input-colour', attributes.notifyInputColour ],
		[ '.sgs-buybox__notify-email', ':hover', '--sgs-buybox-notify-input-colour', attributes.notifyInputColourHover ],
		[ '.sgs-buybox__note-input', '', 'background-color', attributes.noteInputBackgroundColour ],
		[ '.sgs-buybox__note-input', ':hover', 'background-color', attributes.noteInputBackgroundColourHover ],
		[ '.sgs-buybox__note-input', '', '--sgs-field-edge-colour', attributes.noteInputBorderColour ],
		[ '.sgs-buybox__note-input', ':hover', '--sgs-field-edge-colour', attributes.noteInputBorderColourHover ],
		[ '.sgs-buybox__note-input', '', 'color', attributes.noteInputColour ],
		[ '.sgs-buybox__note-input', ':hover', 'color', attributes.noteInputColourHover ],
	];
	let css = '';
	rules.forEach( ( [ part, state, property, stored ] ) => {
		const colour = colourOf( stored );
		if ( colour ) {
			css += `${ root } ${ part }${ state }{${ property }:${ colour };}`;
		}
	} );
	// The second tick colour applies to a pale dot: the second sample dot stands in for one.
	const paleTick = colourOf( attributes.pickerDotTickPaleColour );
	if ( paleTick && attributes.pickerDotTickInside ) {
		css += `${ root } .sgs-buybox-pick__option:nth-child(2) .sgs-buybox-pick__swatch{background-color:#fff;--sgs-pick-dot-tick:${ paleTick };}`;
	}
	return css;
}
