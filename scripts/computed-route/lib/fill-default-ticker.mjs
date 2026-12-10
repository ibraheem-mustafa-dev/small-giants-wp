// The overflow ticker a code-built bar starts with (Spec 48 FR-48-78; Spec 38A FR-38A-44; Bean, 4 December, Design 12).
// A bar of badges inserted in the editor starts with a stored marquee layer that runs only where the badges no longer fit
// their box (`belowBreakpoint: overflow`); a bar the clone builds from code has none, so its badges squeeze or wrap wherever
// the draft's own code shows other wording or drops a claim. The clone therefore writes the same layer on every block that
// offers the choice, unless the draft runs its own marquee there (lib/fill-motion.mjs::motionWrites has written that already).
// A block offers the choice when it declares the `overflowMode` setting and takes the marquee effect; the layer is the block's own shipped one
// (`plugins/sgs-blocks/includes/motion/data/trust-bar-default-ticker.json`), read, never copied here.
import fs from 'fs';
import path from 'path';
import { REPO } from './motion-schema.mjs';

export const TICKER_SETTING = 'overflowMode';
export const TICKER_FILE = path.join( REPO, 'plugins', 'sgs-blocks', 'includes', 'motion', 'data', 'trust-bar-default-ticker.json' );

// The shipped layer: { effect, values }.
export function shippedTicker( file = TICKER_FILE ) {
	const layer = JSON.parse( fs.readFileSync( file, 'utf8' ) );
	return { effect: String( layer.effect ), values: layer.values || {}, id: String( layer.id || layer.effect ) };
}

// Whether the block takes the default ticker: it declares the overflow setting (`hasAttr( block, attr )`) and the editor's
// Effects panel offers it the effect (`offers.qualifying`, lib/motion-effects.mjs::loadEffectOffers), as it must to hold the layer.
export function offersTicker( block, hasAttr, offers, effect = shippedTicker().effect ) {
	return !! hasAttr?.( block, TICKER_SETTING ) && !! offers?.qualifying?.[ block ]?.includes( effect );
}

// What to write on a node's root: { layer } to add, { skip } for a node that keeps what it has (named in a note), { refused }
// when the layer cannot be written as shipped, or null when the block does not offer the choice. `offers`: the editor's offer data. `doc` is the node's
// sgsMotion document so far; `finish( effect, id )` writes and checks one effect (lib/fill-motion.mjs::finishedEffect);
// `place( doc, at, w )` adds it where the root's effects belong (lib/fill-behaviour.mjs::place).
export function defaultTicker( { block, doc, hasAttr, offers, finish, place, shipped = shippedTicker() } ) {
	if ( ! offersTicker( block, hasAttr, offers, shipped.effect ) ) {
		return null;
	}
	const kept = ( doc.elements.root?.effects || [] ).find( ( l ) => l.effect === shipped.effect );
	if ( kept ) {
		return { skip: `the draft's own ${ shipped.effect } (layer ${ kept.id }) stands; no default overflow ticker is added` };
	}
	const w = finish( { effect: shipped.effect, values: shipped.values, devices: null, trigger: null }, shipped.id );
	if ( w.refused ) {
		return { refused: w.refused };
	}
	// A layer that lost a field would run at every width: the range field is what makes it an overflow ticker.
	const lost = Object.keys( shipped.values ).filter( ( k ) => w.dropped.includes( k ) );
	if ( lost.length ) {
		return { refused: `the framework offers no ${ lost.join( ', ' ) } field on ${ shipped.effect }, so the shipped ticker cannot be written as it is` };
	}
	if ( 'root' !== w.target ) {
		return { refused: `${ shipped.effect } sits on ${ w.target }, not the block's root` };
	}
	const p = place( doc, w.target, w );
	return p.placed ? { layer: w.layer } : { skip: `the root already holds ${ shipped.effect }` };
}
