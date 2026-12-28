/**
 * SGS Wishlist Panel — one panel instance's controller.
 *
 * Wires the shared/own-list flow (`normal-view.js`) or the read-only
 * shared-list flow (`shared-view.js`) depending on whether the page URL
 * carries a valid `?sgs-list=` token, plus the delegated Move to basket /
 * Remove / Notify me / Add to my list click handling both flows share.
 *
 * @package
 */
import {
	ensureWishlistReady,
	onWishlistChange,
	toggleWishlistId,
	addWishlistId,
} from '../../shared/wishlist-store';
import { addCartItem } from './api';
import { appendAuthoredText } from '../../utils/authored-text-dom';
import { applyFocus, nextItemId, visibleIds } from './focus-after-remove';
import { mountNotifyForm } from './notify-form';
import { readPanelData, removedAnnouncement } from './labels';
import { renderNormalView } from './normal-view';
import { parseShareToken, renderSharedView } from './shared-view';
import { wireAlerts } from './alerts';
import { wireShare } from './share';

/**
 * Wire one panel instance.
 *
 * @param {HTMLElement} panel The `[data-sgs-wishlist-panel]` root.
 */
export function initPanel( panel ) {
	const itemsEl = panel.querySelector( '[data-sgs-wishlist-items]' );
	const statusEl = panel.querySelector( '[data-sgs-wishlist-status]' );
	const barsEl = panel.querySelector( '[data-sgs-wishlist-bars]' );
	const headingEl = panel.querySelector( '.sgs-wishlist-panel__heading' );
	const headingCountEl = panel.querySelector( '[data-sgs-wishlist-count]' );
	const viewAllEl = panel.querySelector( '[data-sgs-wishlist-view-all]' );
	if ( ! itemsEl || ! barsEl ) {
		return;
	}

	const labels = readPanelData( panel );
	const elements = { itemsEl, barsEl, headingEl, headingCountEl, viewAllEl };

	/**
	 * @param {string} message Announcement text for the panel's live region.
	 */
	function announce( message ) {
		if ( statusEl ) {
			statusEl.textContent = message;
		}
	}

	wireAlerts( barsEl, labels, announce );
	wireShare( barsEl, labels, announce );

	const sharedToken = parseShareToken( window.location.search );

	// The item that takes keyboard focus once the one being removed is gone (`undefined`: no removal pending).
	let focusAfterRender;
	// A removal made by a card's own heart, announced once the list no longer holds the product.
	let heartRemoval;

	if ( sharedToken ) {
		panel.hidden = false;
		renderSharedView( elements, labels, sharedToken );
	} else {
		/**
		 * @param {number[]} [freshIds] The current id list, when already known.
		 */
		async function render( freshIds ) {
			const ids = Array.isArray( freshIds )
				? freshIds
				: await ensureWishlistReady();

			if ( heartRemoval && ! ids.includes( heartRemoval.id ) ) {
				announce( heartRemoval.message );
				heartRemoval = undefined;
			}

			if ( 0 === ids.length ) {
				panel.hidden = ! labels.showWhenEmpty;
				itemsEl.removeAttribute( 'aria-busy' );
				barsEl.innerHTML = '';
				// The typed labels are markup (bold, italic, a link, a line break): inserted as DOM nodes through the one
				// sanitised path, never as an HTML string.
				const message = document.createElement( 'p' );
				message.className = 'sgs-wishlist-panel__empty-message';
				appendAuthoredText( message, labels.emptyText );
				const cta = document.createElement( 'a' );
				cta.className =
					'sgs-wishlist-panel__empty-cta wp-element-button';
				cta.setAttribute( 'href', labels.shopUrl );
				appendAuthoredText( cta, labels.emptyLinkLabel, {
					links: false,
				} );
				itemsEl.replaceChildren( message, cta );
				takePendingFocus( null );
				return;
			}

			panel.hidden = false;
			await renderNormalView( elements, labels, ids, announce );
			takePendingFocus();
		}

		/**
		 * Move focus to where the removal planned, once the list has repainted.
		 *
		 * @param {number|null} [forced] An id (or null: the empty state's button) that overrides the plan.
		 */
		function takePendingFocus( forced ) {
			if ( undefined === focusAfterRender ) {
				return;
			}
			const target = undefined === forced ? focusAfterRender : forced;
			focusAfterRender = undefined;
			applyFocus( itemsEl, target );
		}

		render();
		onWishlistChange( render );
	}

	// A card's own heart removes the product (the wishlist store); the panel only plans focus and the announcement.
	// Capture phase: the store's click action stops the event at the button.
	if ( labels.cardHeartRemoves && ! sharedToken ) {
		itemsEl.addEventListener(
			'click',
			( event ) => {
				const heart = event.target.closest(
					'.sgs-product-card__wishlist'
				);
				const row = heart?.closest( '.sgs-wishlist-panel__row' );
				if ( ! row ) {
					return;
				}
				const productId = Number( row.dataset.productId );
				focusAfterRender = nextItemId(
					visibleIds( itemsEl ),
					productId
				);
				heartRemoval = {
					id: productId,
					message: removedAnnouncement(
						labels,
						row.dataset.productName || ''
					),
				};
			},
			true
		);
	}

	// Move to basket / Remove / Notify me / Add to my list — one delegated
	// listener, shared by both the own-list and the shared-list rows.
	itemsEl.addEventListener( 'click', async ( event ) => {
		const moveButton = event.target.closest(
			'.sgs-wishlist-panel__move-to-basket'
		);
		const removeButton = event.target.closest(
			'.sgs-wishlist-panel__remove'
		);
		const notifyToggle = event.target.closest(
			'.sgs-wishlist-panel__notify-toggle'
		);
		const addToMineButton = event.target.closest(
			'.sgs-wishlist-panel__add-to-mine'
		);

		if ( moveButton ) {
			const productId = Number( moveButton.dataset.productId );
			moveButton.disabled = true;
			try {
				await addCartItem( productId );
				if ( ! sharedToken ) {
					await toggleWishlistId( productId );
				}
				announce( 'Moved to your basket.' );
			} catch {
				announce( labels.errorText );
				moveButton.disabled = false;
			}
			return;
		}

		if ( removeButton ) {
			const productId = Number( removeButton.dataset.productId );
			const removedMessage = removedAnnouncement(
				labels,
				removeButton.dataset.productName || ''
			);
			removeButton.disabled = true;
			focusAfterRender = nextItemId( visibleIds( itemsEl ), productId );
			try {
				await toggleWishlistId( productId );
				announce( removedMessage );
			} catch {
				focusAfterRender = undefined;
				announce( labels.errorText );
				removeButton.disabled = false;
			}
			return;
		}

		if ( notifyToggle ) {
			const productId = Number( notifyToggle.dataset.productId );
			const form = itemsEl.querySelector(
				`.sgs-wishlist-panel__notify-form[data-product-id="${ productId }"]`
			);
			if ( form ) {
				mountNotifyForm( form, productId, labels );
				notifyToggle.setAttribute( 'aria-expanded', 'true' );
			}
			return;
		}

		if ( addToMineButton ) {
			const productId = Number( addToMineButton.dataset.productId );
			addToMineButton.disabled = true;
			try {
				await addWishlistId( productId );
				announce( labels.addToMineLabel );
			} catch {
				announce( labels.errorText );
			}
			addToMineButton.disabled = false;
		}
	} );
}
