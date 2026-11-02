import { importTypes } from '@rancher/auto-import';
import { ActionLocation, IPlugin, PanelLocation } from '@shell/core/types';
import routes from './routes';
import { ANNOTATIONS } from './labels-annotations.js';

interface TemplatedResource {
  id: string;
  type: string;
  metadata?: { name?: string; namespace?: string; annotations?: Record<string, string> };
  canUpdate?: boolean;
  currentRoute: () => { params?: Record<string, string> };
  currentRouter: () => { push: (location: object) => void };
}

// Init the package
export default function(plugin: IPlugin): void {
  // // Auto-import model, detail, edit from the folders
  importTypes(plugin);

  plugin.metadata = require('./package.json');

  plugin.addRoutes(routes);

  plugin.addPanel(PanelLocation.RESOURCE_LIST,
    { mode: ['list'] },
    { component: () => import('./components/MaybeCreateButton.vue') }
  );

  // the values configmap carries only the template annotation, so it is not offered
  plugin.addAction(ActionLocation.TABLE, {}, {
    labelKey: 'uitemplate.editWithTemplate',
    icon:     'icon-edit',
    enabled(resource: TemplatedResource) {
      return !!resource?.metadata?.annotations?.[ANNOTATIONS.TEMPLATE_VALUES] && !!resource.canUpdate;
    },
    invoke(opts: unknown, resources: TemplatedResource[]) {
      const resource = resources[0];
      const { cluster, product } = resource.currentRoute()?.params || {};
      const { name, namespace } = resource.metadata || {};

      resource.currentRouter().push({
        name:   namespace ? 'c-cluster-product-resource-namespace-id-template' : 'c-cluster-product-resource-id-template',
        params: {
          cluster, product, resource: resource.type, namespace, id: name
        },
      });
    }
  });
}
