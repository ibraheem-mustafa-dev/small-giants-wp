// What a draft's own code declares on each part the part-look reader located, read as Fill reads it (the browser's real cascade, a
// token read as its value: scripts/parity/lib/devtools.mjs::declaredValues), in place of the page reader's first matching rule
// (lib/fill-part-look-page.mjs::declared). A computed length the browser only rounded (a 1.5px border computes as 1px) takes the
// declared one. Computed colours stay: they are what the palette tokens are matched against.
import { openDevtools, declaredValues } from '../../parity/lib/devtools.mjs';
import { resolveFinder } from '../../parity/lib/collect.mjs';
import { selectorOfKey } from './part-look-hover.mjs';

const PX = /^-?(?:\d+|\d*\.\d+)px$/;
const FIELD = /^(input|textarea|select)$/;

// One located instance's styles with what its element declares (`declared`: { property: value }). `line-height` set from a line's
// pitch stays the pitch; an image's width and height stay unstated where no rule states them (its attributes are the file's size).
export function applyDeclared( item, declared, { linePitch = false } = {} ) {
	const styles = item.styles;
	for ( const key of Object.keys( styles ) ) {
		if ( key.startsWith( 'decl:' ) ) {
			const prop = key.slice( 5 );
			const fileSize = 'img' === item.tag && ( 'width' === prop || 'height' === prop ) && ! styles[ key ];
			! ( linePitch && 'line-height' === prop ) && ! fileSize && ( styles[ key ] = declared[ prop ] ?? '' );
			continue;
		}
		const said = declared[ key ] ?? '';
		if ( ! ( linePitch && 'line-height' === key ) && PX.test( said ) && PX.test( styles[ key ] ?? '' ) && Math.abs( parseFloat( said ) - parseFloat( styles[ key ] ) ) < 1 ) {
			styles[ key ] = said;
		}
	}
	return item;
}

// Applies it to every instance of `found` (findPartsInPage's answer) on the open draft page. An element the reader cannot name or
// see keeps what the page reader found.
export async function declaredFromCascade( { page, found, spec } ) {
	const items = Object.entries( found ).flatMap( ( [ part, list ] ) => list.map( ( item ) => ( { part, item } ) ) ).filter( ( { part, item } ) => item.styles && ! ( spec.parts?.[ part ]?.placeholder && FIELD.test( item.tag ) ) );
	if ( ! items.length ) {
		return;
	}
	const cdp = await openDevtools( page );
	try {
		for ( const { part, item } of items ) {
			const selector = selectorOfKey( item.key );
			const declared = selector ? await declaredValues( cdp, selector, resolveFinder.toString(), null, { tokens: true } ) : null;
			declared && applyDeclared( item, declared, { linePitch: !! spec.parts?.[ part ]?.linePitch } );
		}
	} finally {
		await cdp.detach();
	}
}
