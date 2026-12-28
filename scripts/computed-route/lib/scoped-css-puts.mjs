// The one writer of a scoped rule on a node: its Additional CSS, scope key and label. It imports only the tree reader and the menu item
// box, so a module the width gate itself loads can write a scoped rule too.
import { createHash } from 'node:crypto';
import { onItemBoxes } from './menu-item-box.mjs';
import { refOf } from './tree.mjs';

// The scope key of a node's Additional CSS (`sgsCustomCssId`; includes/custom-css.php::sgs_custom_css_uid prints it as the
// class `sgs-c-<key>` and accepts 4 to 16 lowercase letters and digits). A page draws several surfaces at once (the header,
// the footer, a drawer and the page itself), so a key made from a node's position in its own tree repeats across them and
// one surface's rule lands on another's element: the key is a hash of the node's own ref (`cr-ref-<surface>-<n>`,
// lib/tree.mjs::addRefs), which no other node of the site carries. A node with no ref keeps `fallback`.
export function scopeKeyOf( node, fallback ) {
	const ref = refOf( node );
	return ref ? `c${ createHash( 'sha1' ).update( ref ).digest( 'hex' ).slice( 0, 11 ) }` : String( fallback ).slice( 0, 16 );
}

// The three settings that hold a scoped rule on a node (Additional CSS, its scope key and its label): [ { attr, value, prop } ]
// to write, appending to what the node holds; empty when the node already holds the rule text. Every writer of a scoped
// rule (the width gate, the width ladder) goes through this one function. A menu item's line, fill, border, padding and
// height are written on its box (lib/menu-item-box.mjs::onItemBoxes), whichever pass composed the selector.
export function scopedCssPuts( node, { css: composed, label, index, why } ) {
	const css = onItemBoxes( composed );
	const had = ( a ) => node.attributes?.[ a ] || '';
	if ( had( 'sgsCustomCss' ).includes( css ) ) {
		return [];
	}
	return [
		{ attr: 'sgsCustomCss', value: [ had( 'sgsCustomCss' ), css ].filter( Boolean ).join( ' ' ), prop: `${ why }: scoped @media rule` },
		{ attr: 'sgsCustomCssId', value: had( 'sgsCustomCssId' ) || scopeKeyOf( node, `wgate${ index }` ), prop: `${ why }: scope key` },
		{ attr: 'sgsCustomCssNote', value: [ had( 'sgsCustomCssNote' ), label ].filter( Boolean ).join( '; ' ), prop: `${ why }: label` },
	];
}
