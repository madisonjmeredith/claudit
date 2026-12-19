// Made-up Tag Manager and GA4 responses. Never save a real property's here: they hold customer data.
export const container = {
  containerVersion: {
    containerVersionId: '12', name: 'Holiday tags',
    container: { publicId: 'GTM-EXAMPLE' },
    tag: [
      { tagId: '1', name: 'Google tag', type: 'googtag', parameter: [{ type: 'template', key: 'tagId', value: 'G-EXAMPLE001' }], firingTriggerId: ['2147479553'] },
      { tagId: '2', name: 'UET consent', type: 'html', parameter: [{ type: 'template', key: 'html', value: "<script>window.uetq = window.uetq || []; window.uetq.push('consent', 'default', { ad_storage: 'denied' });</script>" }], firingTriggerId: ['2147479553'] },
      { tagId: '3', name: 'Chat widget', type: 'html', parameter: [{ type: 'template', key: 'html', value: '<script src="https://chat.example.test/widget.js"></script>' }], firingTriggerId: ['2147479553'] },
      { tagId: '4', name: 'Pixel base', type: 'html', parameter: [{ type: 'template', key: 'html', value: "<script>fbq('consent', 'revoke'); n.src='https://pixel.example.test/events.js';</script>" }], firingTriggerId: ['5'] },
    ],
    trigger: [{ triggerId: '5', name: 'Cart opened', type: 'customEvent' }],
    variable: [],
  },
};
