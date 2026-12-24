// The parts a tick box shows only once it is ticked (a locator group's `probe: tick`, data/part-locators.json: the basket gift
// switch's note box, which the draft draws inside a condition on the tick). A first read finds the switch as the page opens, with no
// note box; the probe ticks the tick box located as the group's `probePart` and reads the page again, and each part the first read did
// not locate takes the second read (the note box's field and note). A part the first read located keeps its first read, so the box
// and the switch are read as the shop first shows them. A tick box a pointer cannot reach (in a closed panel) is sent the click
// event instead. A tick that does not take (the element is gone) reads nothing more. Each instance in `found` carries its `key` (lib/fill-part-look-page.mjs::findPartsInPage's pathOf).
import { selectorOfKey } from './part-look-hover.mjs';
import { findPartsInPage } from './fill-part-look.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';
import { settleAfter, ACTION_MS } from '../../parity/lib/devtools.mjs';

// How long a pointer may take to reach the tick box before it counts as out of reach.
const REACH_MS = 2000;

// Adds to `found` (changed in place) the parts the ticked page shows; returns the names of the parts it added. The page is left
// ticked, so the caller reads nothing else from it afterwards.
export async function readTick( { page, found, spec, names, props, pages, settleMs = 500, find = findPartsInPage, log = () => {} } ) {
	const tick = spec.probePart ? found[ spec.probePart ]?.[ 0 ] : null;
	const selector = tick && selectorOfKey( tick.key );
	if ( ! selector ) {
		return [];
	}
	try {
		const box = page.locator( selector ).first();
		if ( ! await box.count() ) {
			throw new Error( 'the tick box is not on the page' );
		}
		// A tick box in a panel drawn closed (a basket drawer off the screen) takes no pointer click, so it takes the event.
		const reached = await box.click( { trial: true, timeout: REACH_MS } ).then( () => true, () => false );
		await ( reached ? box.click( { timeout: ACTION_MS } ) : box.dispatchEvent( 'click', undefined, { timeout: ACTION_MS } ) );
		await settleAfter( page, settleMs );
		const again = await page.evaluate( find, { spec, names, props, pages, pxTol: PX_TOL } );
		const added = names.filter( ( part ) => ! found[ part ]?.length && again[ part ]?.length );
		added.forEach( ( part ) => ( found[ part ] = again[ part ] ) );
		return added;
	} catch ( e ) {
		log( `tick of ${ spec.probePart } (${ tick.key }) not read: ${ e.message.split( '\n' )[ 0 ] }` );
		return [];
	}
}
