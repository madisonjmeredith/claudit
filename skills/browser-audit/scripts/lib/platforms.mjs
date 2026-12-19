const SEARCH_INPUT = 'input[type="search"], input[name="q"]';

export const PLATFORMS = {
  shopify: {
    paths: { results: '/search?q={query}', cart: '/cart', product: '/products/{handle}', add: '/cart/add?id={variant}&quantity=1' },
    selectors: {
      option: [
        'form[action*="/cart/add"] input[type="radio"]',
        'variant-selects input[type="radio"]',
        'variant-radios input[type="radio"]',
        'form[action*="/cart/add"] select',
      ].join(', '),
      searchInput: SEARCH_INPUT,
    },
    watch: ['form[action*="/cart/add"]'],
  },
  magento: {
    paths: { results: '/catalogsearch/result/?q={query}', cart: '/checkout/cart/' },
    selectors: {
      addToCart: '#product-addtocart-button',
      option: '.swatch-option, input[type="radio"][name^="super_attribute"], select[name^="super_attribute"]',
      searchInput: SEARCH_INPUT,
    },
    watch: ['#product_addtocart_form', '.product-item'],
  },
  site: {
    paths: {},
    selectors: { searchInput: SEARCH_INPUT },
    watch: ['form'],
  },
};
