// The input part of a form field in the skeleton (Spec 48 FR-48-6). The form block's settings paint every field's input part
// (framework DB: `sgs/form` settings with the css_element `rules.formControl.inputPart`), and a field block's calibration names
// that part by its own path. A field node's draft control is therefore the node's `draftSlots` entry at that path, so Fill reads
// the control's look on the element that paints it. The path is the longest tail of the form block's calibrated home slot for the
// part that is also an element of the field block's own calibration, so a field whose calibration does not hold the part (the
// file zone, the consent tick) gets no slot.
import { partHome, exactHome } from './fill-part-pairing.mjs';
import { LOOSE } from './resolve.mjs';

// db: the framework DB; rules: skeleton-decisions `rules.formControl`; block: the field block; calSettings( slug ) and
// calKeys( slug ): the calibration's settings and element keys. Returns the slot path, or null.
export function fieldInputSlot( { db, rules, block, calSettings, calKeys } ) {
	if ( ! db || ! rules?.inputPart || ! rules?.inputPartHost ) {
		return null;
	}
	const home = partHome( db, rules.inputPartHost, { settings: calSettings( rules.inputPartHost ) }, rules.inputPart, null );
	if ( ! home ) {
		return null;
	}
	const steps = home.split( ' > ' );
	const own = new Map( calKeys( block ).map( ( k ) => [ LOOSE( k ), k ] ) );
	for ( let i = 0; i < steps.length; i++ ) {
		const hit = own.get( steps.slice( i ).join( ' > ' ) );
		if ( hit ) {
			return hit;
		}
	}
	return null;
}

// The slot of a field block's control part for a control held by a field wrapper the block stands on (rules.formControl.wrapperAnchored): the
// shortest calibrated element path of the block whose tag is the control's (`input`, `select`, `textarea`), else, where the block has no
// calibration to name it, the control's tag, which Fill reads as no setting's slot. A hidden input draws nothing, so it is never the
// control (the file field carries its upload's id in one). block, tag: the field block and the control's tag; calKeys( slug ) and
// calTags( slug ): the calibration's element keys and the tag each calibrated element has; pathAttrs: the attributes read per path.
export function fieldControlSlot( { block, tag, calKeys, calTags, pathAttrs = {} } ) {
	const tags = calTags?.( block ) || {};
	const own = ( calKeys?.( block ) || [] ).filter( ( k ) => tag === tags[ k ] && 'hidden' !== pathAttrs?.[ k ]?.type ).sort( ( a, b ) => a.length - b.length || a.localeCompare( b ) );
	return own[ 0 ] ?? tag;
}

// The calibrated slot of a part of the form block (a framework DB css_element: the step counter, the Next button), the exact slot
// most of that part's settings are calibrated at, or null when the calibration has none. The form's Previous, Next and Submit
// buttons are one class at three `:nth-of-type` positions, so the slot keeps its position (lib/fill-part-pairing.mjs::exactHome): the
// loose home would hand the Submit button's look to whichever of the three positions a setting is listed at first, the Next
// button's, whose settings the form prints only on a multi-step form.
export const formPartSlot = ( db, settings, part ) => ( db ? exactHome( db, 'sgs/form', { settings }, part ) : null );
