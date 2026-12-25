// The draft's element for a block can be the form control the block draws inside its own wrapper (a search box whose draft
// element is the input). The control's box and type looks then belong to the block's declared part named for that tag
// (block.json supports.sgs.elements.<tag>.selector); margin, width and placing stay the wrapper's.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { blockElementsOf } from './part-look-verify.mjs';

const REPO = path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..' );
const CONTROLS = [ 'input', 'select', 'textarea' ];
const CONTROL_LOOK = /^(background|border|padding|box-shadow|outline|font|text-)|^(color|line-height|letter-spacing|height|min-height|accent-color|caret-color)$/;

// The part's selector when `target` (a node's root target, slot '') read such a control and `prop` is one of its looks; else null.
export function controlPartSlot( { block, target, reads, prop, elements = null } ) {
	if ( '' !== ( target.slot ?? '' ) || ! CONTROL_LOOK.test( prop ) ) {
		return null;
	}
	const tag = Object.values( reads.widths || {} ).map( ( w ) => w?.[ target.id ]?.form?.tag ).find( ( t ) => CONTROLS.includes( t ) );
	const selector = tag ? ( elements ?? blockElementsOf( REPO, String( block ).split( '/' )[ 1 ] ) )[ tag ]?.selector : null;
	return 'string' === typeof selector && /^\.[\w-]+$/.test( selector ) ? selector : null;
}
