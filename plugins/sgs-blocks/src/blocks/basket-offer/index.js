import { registerBlockType } from '@wordpress/blocks';
// eslint-disable-next-line import/no-unresolved -- WooCommerce provides this module as the wc.blocksCheckout global (see webpack.config.js).
import { registerCheckoutBlock } from '@woocommerce/blocks-checkout';
import metadata from './block.json';
import Edit from './edit';
import Save from './save';
import './style.css';
import './editor.css';

// Registering with WooCommerce lets the editor offer the block in the Cart block's items column; the block itself keeps no
// `parent`, so it stays available everywhere else. On the front end the server markup is kept as it is (view.js).
registerCheckoutBlock( {
	metadata: { ...metadata, parent: [ 'woocommerce/cart-items-block' ] },
	component: () => null,
} );

registerBlockType( metadata.name, {
	edit: Edit,
	save: Save,
} );
