import TemplateIndex from './pages/index.vue';

// the id routes edit a resource created from a template
// namespace and id are route params because the shell masthead reads them from the route
const routes = [
  {
    name:      'c-cluster-product-resource-template',
    path:      '/c/:cluster/:product/:resource/template',
    component: TemplateIndex,
  },
  {
    name:      'c-cluster-product-resource-id-template',
    path:      '/c/:cluster/:product/:resource/:id/template',
    component: TemplateIndex,
  },
  {
    name:      'c-cluster-product-resource-namespace-id-template',
    path:      '/c/:cluster/:product/:resource/:namespace/:id/template',
    component: TemplateIndex,
  },
];

export default routes;
