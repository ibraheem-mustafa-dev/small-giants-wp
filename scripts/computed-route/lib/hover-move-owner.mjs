// One holder per hover move (lib/part-hover-motion.mjs writes it, lib/fill-residual-css.mjs asks before a rule). A move the draft
// makes on one element is saved once, at the place in the block's motion nearest that element: the part's (its motion hover, or its
// button's lift distance) where the block holds that part's move, else the whole block's (sgsMotion root). The block gives its move
// up only to a part that holds it, and no Custom CSS rule repeats a move either of them holds.
import { transformMatrix, sameMatrix } from './css-matrix.mjs';

const TOL = { tol: 0.002, tolPx: 0.5 };

// The draft element a template finder names, without its entry component (`Root>Head@7#0/4#0` and `Cart>Head@7#0/4#0` are one element).
export const elementOf = ( tpl ) => ( tpl ? String( tpl ).replace( /^[^>/]+/, '' ) : null );

// Whether a motion element's hover moves it, rather than only timing or painting it.
export const holdsTranslate = ( element ) => [ 'translateX', 'translateY' ].some( ( k ) => undefined !== element?.hover?.state?.values?.[ k ] );

// Whether the block's root motion hover already moves the block as every one of these hovered transforms does.
export function rootHolds( doc, transforms ) {
	const v = doc?.elements?.root?.hover?.state?.values;
	if ( ! v || v.rotateX || v.rotateY || ! transforms.length ) {
		return false;
	}
	const pose = transformMatrix( `translate(${ v.translateX ?? 0 }px, ${ v.translateY ?? 0 }px) rotate(${ v.rotate ?? 0 }deg) scale(${ v.scale ?? 1 })` );
	return ! sameMatrix( pose, transformMatrix( 'none' ), TOL ) && transforms.every( ( raw ) => sameMatrix( pose, transformMatrix( raw ), TOL ) );
}

// Who already holds the move a rule with these hovered transforms would make on draft element `tpl` of the block at `ref`: 'root'
// (the root reads that element, `rootTpl`, and its hover is that pose), a part's name (the part pass gave that element's move to it
// and said so on its write, `holdsMove`), or null.
export function moveHolder( { doc, ref, tpl, rootTpl, transforms, writes } ) {
	if ( ! tpl || ! transforms.length ) {
		return null;
	}
	if ( tpl === rootTpl && rootHolds( doc, transforms ) ) {
		return 'root';
	}
	const drawn = ( raw, drafts ) => drafts.some( ( d ) => sameMatrix( transformMatrix( d ), transformMatrix( raw ), TOL ) );
	const given = ( writes || [] ).find( ( w ) => w.node === ref && w.holdsMove?.element === elementOf( tpl ) && transforms.every( ( raw ) => drawn( raw, w.holdsMove.drafts ) ) );
	return given?.holdsMove.part ?? null;
}
