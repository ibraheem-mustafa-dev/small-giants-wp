/**
 * Checkout order summary extras: an Edit link in the summary heading bar and the product's brand under each line's
 * name. WooCommerce draws the summary in React, so the page runs this once, with the block's settings, and it
 * (re)applies both whenever the summary redraws. The brand comes from the Store API cart line's `extensions.sgs.brand`.
 *
 * It also puts `loginPrefix` in a span beside the Log in link (outside it), so only the link is clickable. With
 * `loginPlacement` 'below' the words and a copy of the link make a line of their own at the end of the Contact step, and
 * the heading's link is hidden while that line is drawn (line-items.php::sgs_commerce_look_login_prefix_css).
 *
 * `config`: { editLabel: string, editUrl: string, brand: boolean, loginPrefix: string, signedInLine: string, couponOpen?: true,
 * loginPlacement?: 'below', barShow?: string, barHide?: string, emailPlaceholder?: string }.
 *
 * `emailPlaceholder` is the example address set as the contact step's email box placeholder.
 *
 * `barShow` and `barHide` are the words of the summary's folding bar, closed and open. WooCommerce gives the title row
 * `role="button"` only where the summary folds, so the wide summary's title keeps its own words.
 *
 * `signedInLine` is a paragraph at the end of the Contact step (set only for a signed-in customer).
 *
 * `couponOpen` opens the summary's coupon panel once, the first time it is drawn closed, through its own button (so
 * WooCommerce's panel state and `aria-expanded` follow); a shopper who closes it again keeps it closed. Opening it
 * leaves the focus where it was.
 */
( function ( config, root ) {
	var WRAPPER = '.wp-block-woocommerce-checkout';
	var LOGIN = '.wc-block-checkout__login-prompt';
	// The heading bar: the wide summary's title row, and the stacked summary's heading wrapper.
	var TITLES = [
		'.wp-block-woocommerce-checkout-order-summary-block .wc-block-components-checkout-order-summary__title',
		'.checkout-order-summary-block-fill-wrapper .wc-block-components-checkout-step__heading',
	];
	var CONTACT = '.wp-block-woocommerce-checkout-contact-information-block';
	var COUPON = '.wp-block-woocommerce-checkout-order-summary-coupon-form-block';
	var COUPON_TOGGLE = COUPON + ' .wc-block-components-panel__button[aria-expanded="false"]';
	// The events that show the shopper has taken hold of the page.
	var TOUCHED = [ 'pointerdown', 'keydown', 'wheel', 'touchstart' ];
	var couponOpened = false;
	var BAR_TEXT = WRAPPER + ' .wc-block-components-checkout-order-summary__title-text';
	var ITEM = '.wc-block-components-order-summary-item';
	var NAME = '.wc-block-components-product-name';

	function cartItems( win ) {
		try {
			var store = win.wp.data.select( 'wc/store/cart' );
			var data = store && store.getCartData ? store.getCartData() : null;
			return data && Array.isArray( data.items ) ? data.items : EMPTY;
		} catch ( e ) {
			return EMPTY;
		}
	}

	function brandFor( items, link ) {
		var href = link.getAttribute( 'href' ) || '';
		var text = ( link.textContent || '' ).trim();
		for ( var i = 0; i < items.length; i++ ) {
			var item = items[ i ];
			var sameUrl = href && item.permalink && item.permalink === href;
			var sameName = text && item.name && String( item.name ).trim() === text;
			if ( sameUrl || sameName ) {
				return item.extensions && item.extensions.sgs && item.extensions.sgs.brand ? String( item.extensions.sgs.brand ) : '';
			}
		}
		return '';
	}

	// The sign-in words and link as the Contact step's last line. React adds its own fields (a password) at the end of the
	// step, so the line moves back under them.
	function placeLogin( doc ) {
		var prompt = doc.querySelector( LOGIN );
		var contact = doc.querySelector( CONTACT );
		var line = doc.querySelector( '.sgs-checkout-login-line' );
		if ( ! prompt || ! contact ) {
			if ( line ) {
				line.parentNode.removeChild( line );
			}
			return;
		}
		var host = contact.querySelector( '.wc-block-components-checkout-step__content' ) || contact;
		if ( ! line ) {
			line = doc.createElement( 'p' );
			line.className = 'sgs-checkout-login-line';
			line.appendChild( doc.createTextNode( config.loginPrefix ? config.loginPrefix.replace( /\s*$/, ' ' ) : '' ) );
			var copy = doc.createElement( 'a' );
			copy.className = 'sgs-checkout-login-link';
			line.appendChild( copy );
		}
		var link = line.querySelector( '.sgs-checkout-login-link' );
		var href = prompt.getAttribute( 'href' ) || '';
		var words = ( prompt.textContent || '' ).trim();
		if ( link.getAttribute( 'href' ) !== href ) {
			link.setAttribute( 'href', href );
		}
		if ( link.textContent !== words ) {
			link.textContent = words;
		}
		if ( host.lastElementChild !== line ) {
			host.appendChild( line );
		}
	}

	// The words go into the text node React drew, so React keeps its hold on it; the title's own words come back when
	// the row stops being a button.
	function barWords( doc ) {
		doc.querySelectorAll( BAR_TEXT ).forEach( function ( text ) {
			var bar = text.parentNode;
			var node = text.firstChild;
			if ( ! node || 3 !== node.nodeType ) {
				return;
			}
			var now = node.nodeValue;
			var ours = now === config.barShow || now === config.barHide;
			var want = text.sgsOwnWords;
			if ( 'button' === bar.getAttribute( 'role' ) ) {
				if ( ! ours ) {
					text.sgsOwnWords = now;
				}
				want = 'true' === bar.getAttribute( 'aria-expanded' ) ? config.barHide : config.barShow;
			} else if ( ! ours ) {
				return;
			}
			if ( want && want !== now ) {
				node.nodeValue = want;
			}
		} );
	}

	// Opens a panel on load without taking the focus: WooCommerce focuses the field it draws inside, sometimes a moment
	// after the click. Focus that lands in the panel before the shopper has touched the page goes back where it was.
	function openQuietly( doc, toggle, panel ) {
		var before = doc.activeElement;
		var x = root.scrollX;
		var y = root.scrollY;
		function done() {
			doc.removeEventListener( 'focusin', back, true );
			TOUCHED.forEach( function ( type ) {
				doc.removeEventListener( type, done, true );
			} );
		}
		function back( event ) {
			if ( ! panel.contains( event.target ) ) {
				return;
			}
			done();
			if ( before && before !== doc.body && before.isConnected ) {
				before.focus( { preventScroll: true } );
			} else {
				event.target.blur();
			}
			if ( root.scrollX !== x || root.scrollY !== y ) {
				root.scrollTo( x, y );
			}
		}
		doc.addEventListener( 'focusin', back, true );
		TOUCHED.forEach( function ( type ) {
			doc.addEventListener( type, done, true );
		} );
		root.setTimeout( done, 10000 );
		toggle.click();
	}

	function apply() {
		var doc = root.document;
		if ( ! doc ) {
			return;
		}
		if ( config.editLabel && config.editUrl ) {
			TITLES.forEach( function ( selector ) {
				var title = doc.querySelector( selector );
				if ( title && ! title.querySelector( '.sgs-checkout-summary-edit' ) ) {
					var a = doc.createElement( 'a' );
					a.className = 'sgs-checkout-summary-edit';
					a.setAttribute( 'href', config.editUrl );
					a.textContent = config.editLabel;
					title.appendChild( a );
				}
			} );
		}
		if ( 'below' === config.loginPlacement ) {
			placeLogin( doc );
		} else if ( config.loginPrefix ) {
			var prompt = doc.querySelector( LOGIN );
			if ( prompt && prompt.parentNode ) {
				if ( ! doc.querySelector( '.sgs-checkout-login-prefix' ) ) {
					// After the link in the DOM: WooCommerce floats the link right, and a second right float lands to
					// its left, so the text reads before the link on screen. Where the words have a row of their own
					// (`loginRunning`) they are one run of text, so they go before it. The link node is never moved.
					var prefix = doc.createElement( 'span' );
					prefix.className = 'sgs-checkout-login-prefix';
					prefix.setAttribute( 'aria-hidden', 'true' );
					prefix.textContent = config.loginPrefix;
					prompt.insertAdjacentElement( config.loginRunning ? 'beforebegin' : 'afterend', prefix );
				}
				// The span is hidden from assistive technology, so the link carries the whole phrase as its name
				// (the visible label stays inside it). Only the attribute is set; React keeps the node.
				var name = config.loginPrefix.trim() + ' ' + ( prompt.textContent || '' ).trim();
				if ( prompt.getAttribute( 'aria-label' ) !== name ) {
					prompt.setAttribute( 'aria-label', name );
				}
			}
		}
		if ( config.signedInLine ) {
			var contact = doc.querySelector( CONTACT );
			if ( contact && ! contact.querySelector( '.sgs-checkout-signed-in' ) ) {
				var note = doc.createElement( 'p' );
				note.className = 'sgs-checkout-signed-in';
				note.textContent = config.signedInLine;
				if ( config.signedInLink && config.signedInLink.url ) {
					var account = doc.createElement( 'a' );
					account.href = config.signedInLink.url;
					account.textContent = config.signedInLink.label;
					note.append( ' ', account );
				}
				contact.appendChild( note );
			}
		}
		if ( config.barShow ) {
			barWords( doc );
		}
		if ( config.emailPlaceholder ) {
			var email = doc.querySelector( '.wc-block-checkout__contact-fields input#email' );
			if ( email && email.getAttribute( 'placeholder' ) !== config.emailPlaceholder ) {
				email.setAttribute( 'placeholder', config.emailPlaceholder );
			}
		}
		if ( config.couponOpen && ! couponOpened ) {
			var toggle = doc.querySelector( COUPON_TOGGLE );
			if ( toggle ) {
				couponOpened = true;
				openQuietly( doc, toggle, toggle.closest( COUPON ) );
			}
		}
		if ( config.brand ) {
			var items = cartItems( root );
			doc.querySelectorAll( ITEM ).forEach( function ( row ) {
				if ( row.querySelector( '.sgs-checkout-item-brand' ) ) {
					return;
				}
				var link = row.querySelector( NAME );
				var brand = link ? brandFor( items, link ) : '';
				if ( brand ) {
					var span = doc.createElement( 'span' );
					span.className = 'sgs-checkout-item-brand';
					span.textContent = brand;
					link.insertAdjacentElement( 'beforebegin', span );
				}
			} );
		}
	}

	var queued = false;
	var EMPTY = [];

	/** One pass per animation frame, however many changes arrive in it. */
	function schedule() {
		if ( queued ) {
			return;
		}
		queued = true;
		root.requestAnimationFrame( function () {
			queued = false;
			apply();
		} );
	}

	function start() {
		var doc = root.document;
		var observer = null;
		var unsubscribe = null;

		// Until the order summary exists the page body is watched for it; from then on only the summary is, and the
		// body watch is disconnected. A summary that React replaces sends the watch back to the body.
		function watchBody() {
			if ( observer ) {
				observer.disconnect();
			}
			observer = new root.MutationObserver( function () {
				if ( watchSummary() ) {
					schedule();
				}
			} );
			observer.observe( doc.body, { childList: true, subtree: true } );
		}

		function watchSummary() {
			var wrapper = doc.querySelector( WRAPPER );
			if ( ! wrapper ) {
				return false;
			}
			if ( observer ) {
				observer.disconnect();
			}
			observer = new root.MutationObserver( function () {
				if ( ! wrapper.isConnected ) {
					watchBody();
				}
				schedule();
			} );
			var what = { childList: true, subtree: true };
			if ( config.barShow ) {
				// Opening the bar changes only an attribute, and a redraw may rewrite only the words.
				what.attributes = true;
				what.attributeFilter = [ 'aria-expanded', 'role' ];
				what.characterData = true;
			}
			observer.observe( wrapper, what );
			return true;
		}

		/** Apply the extras once, then watch the page and the cart store for redraws. */
		function connect() {
			apply();
			if ( ! watchSummary() ) {
				watchBody();
			}
			if ( config.brand && root.wp && root.wp.data && root.wp.data.subscribe ) {
				var last = EMPTY;
				unsubscribe = root.wp.data.subscribe( function () {
					var items = cartItems( root );
					if ( items !== last ) {
						last = items;
						schedule();
					}
				} );
			}
		}

		function disconnect() {
			if ( observer ) {
				observer.disconnect();
				observer = null;
			}
			if ( 'function' === typeof unsubscribe ) {
				unsubscribe();
			}
			unsubscribe = null;
		}

		connect();
		// A page left through the back-forward cache keeps its DOM and script state, so it stops watching on `pagehide`
		// and watches again (re-applying the extras React may have redrawn) when `pageshow` says it was restored.
		root.addEventListener( 'pagehide', disconnect );
		root.addEventListener( 'pageshow', function ( event ) {
			if ( event.persisted && ! observer ) {
				connect();
			}
		} );
	}

	if ( 'loading' === root.document.readyState ) {
		root.document.addEventListener( 'DOMContentLoaded', start );
	} else {
		start();
	}
}( window.sgsCheckoutSummaryExtrasConfig, window ) );
