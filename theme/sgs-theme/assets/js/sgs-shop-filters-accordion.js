/**
 * SGS Shop Filter Drawer — filter groups as <details> accordions, kept through
 * WooCommerce's re-renders.
 *
 * build( root ): wraps each `.sgs-shop-filters__group-heading` and the blocks
 * that follow it (up to the next heading) in <details class="sgs-shop-filters__group">
 * (a switch block stands alone, so it stays outside and is never hidden),
 * the heading moved inside the <summary> so it keeps its styling and stays a real
 * heading in the outline. A heading with the class `sgs-filter-open` (the block's
 * Additional CSS class) starts its group expanded; with none marked, the first
 * group is open and the rest start collapsed (a collapsed panel is short enough
 * for the sticky sidebar to travel).
 *
 * A group whose every filter WooCommerce hides (no choices among the current
 * results) is not shown, heading included, and returns when its filter does.
 *
 * watch( dialog ): the product-filters block is an Interactivity router region.
 * Choosing a filter navigates on the client and re-renders that region from the
 * server's HTML, which drops every group, count and segmented row built here.
 * The watcher rebuilds the groups when headings reappear outside a group,
 * restores each group's open state as the shopper left it, and fires
 * `sgs-shop-filters:rebuilt` on the dialog so the per-group looks
 * (sgs-shop-filters-groups.js) run again.
 *
 * Every node the SGS scripts build inside a group carries `data-sgs-generated`
 * (GENERATED). A group dissolved after a re-render keeps WooCommerce's own nodes
 * and drops the generated ones, because the rebuilt event makes them again: kept,
 * each would sit beside its new copy, a second segmented row under the first.
 *
 * @package SGS\Theme
 */

( function () {
	'use strict';

	const HEADING = '.sgs-shop-filters__group-heading';
	const GROUP = 'sgs-shop-filters__group';
	const GENERATED = 'data-sgs-generated';
	// A control with its own label (the filter switch block) belongs to no group.
	const STANDALONE = '.sgs-filter-switch';
	// WooCommerce's class on a filter that has nothing to choose from.
	const HIDDEN_FILTER = 'wc-block-product-filter--hidden';

	// A heading block's generated class (sgs-hdg-xxxxxxxx) is stable across renders.
	function keyOf( heading ) {
		const own = Array.from( heading.classList ).find( function ( c ) {
			return /^sgs-hdg-/.test( c );
		} );
		return own || heading.textContent.trim();
	}

	function build( root, openState ) {
		const headings = Array.from( root.querySelectorAll( HEADING ) ).filter( function ( h ) {
			return ! h.closest( '.' + GROUP );
		} );
		const anyMarked = headings.some( function ( h ) {
			return h.classList.contains( 'sgs-filter-open' );
		} );

		headings.forEach( function ( heading, index ) {
			const contents = [];
			let node = heading.nextElementSibling;
			while ( node && ! node.matches( HEADING ) ) {
				if ( ! node.matches( STANDALONE ) ) {
					contents.push( node );
				}
				node = node.nextElementSibling;
			}
			// A lone heading with no controls would become an empty expander.
			if ( ! contents.length ) {
				return;
			}
			const details = document.createElement( 'details' );
			details.className = GROUP;
			const key = keyOf( heading );
			const byDefault = anyMarked ? heading.classList.contains( 'sgs-filter-open' ) : 0 === index;
			details.open = openState && key in openState ? openState[ key ] : byDefault;

			const summary = document.createElement( 'summary' );
			summary.className = 'sgs-shop-filters__group-summary';
			summary.setAttribute( GENERATED, '' );
			heading.parentNode.insertBefore( details, heading );
			summary.appendChild( heading );
			details.appendChild( summary );
			contents.forEach( function ( el ) {
				details.appendChild( el );
			} );
		} );
		hideEmptyGroups( root );
		return headings.length;
	}

	// Shows each group only while WooCommerce shows one of its own blocks.
	function hideEmptyGroups( root ) {
		root.querySelectorAll( 'details.' + GROUP ).forEach( function ( group ) {
			const own = Array.from( group.children ).filter( function ( el ) {
				return ! el.hasAttribute( GENERATED );
			} );
			const empty = own.length > 0 && own.every( function ( el ) {
				return el.classList.contains( HIDDEN_FILTER );
			} );
			if ( group.hidden !== empty ) {
				group.hidden = empty;
			}
		} );
	}

	// A group left with no heading inside it (the heading was re-rendered away).
	function emptyGroups( root ) {
		return Array.from( root.querySelectorAll( 'details.' + GROUP ) ).filter( function ( g ) {
			return ! g.querySelector( HEADING );
		} );
	}

	// Dissolves each headless group: the nodes SGS generated (its summary, a
	// segmented row) are dropped, WooCommerce's own content is moved back out in
	// place so no filter control is lost, then the shell is removed.
	function unwrapEmptyGroups( root ) {
		emptyGroups( root ).forEach( function ( group ) {
			Array.from( group.childNodes ).forEach( function ( child ) {
				if ( child.nodeType === 1 && child.hasAttribute( GENERATED ) ) {
					return;
				}
				group.parentNode.insertBefore( child, group );
			} );
			group.parentNode.removeChild( group );
		} );
	}

	function watch( dialog ) {
		const openState = {};
		dialog.addEventListener( 'toggle', function ( event ) {
			const group = event.target;
			const heading = group.classList && group.classList.contains( GROUP ) ? group.querySelector( HEADING ) : null;
			if ( heading ) {
				openState[ keyOf( heading ) ] = group.open;
			}
		}, true );

		let queued = false;
		// Class changes are watched too: WooCommerce can hide or show a filter in place.
		const watched = { childList: true, subtree: true, attributes: true, attributeFilter: [ 'class' ] };
		const observer = new MutationObserver( function () {
			if ( queued ) {
				return;
			}
			queued = true;
			window.requestAnimationFrame( function () {
				queued = false;
				const loose = Array.from( dialog.querySelectorAll( HEADING ) ).some( function ( h ) {
					return ! h.closest( '.' + GROUP );
				} );
				if ( ! loose && ! emptyGroups( dialog ).length ) {
					hideEmptyGroups( dialog );
					return;
				}
				observer.disconnect();
				unwrapEmptyGroups( dialog );
				build( dialog, openState );
				dialog.dispatchEvent( new CustomEvent( 'sgs-shop-filters:rebuilt' ) );
				observer.observe( dialog, watched );
			} );
		} );
		observer.observe( dialog, watched );
	}

	window.sgsShopFiltersAccordion = { build: build, watch: watch };
} )();
