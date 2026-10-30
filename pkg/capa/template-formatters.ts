import {
  computed, ref, watch, PropType, Ref
} from 'vue';
import { Store, useStore } from 'vuex';
import { _CREATE } from '@shell/config/query-params';
import { stringify } from '@shell/utils/error';
import { UBUNTU_LTS_AMI_NAME_PATTERNS } from './machine-config/constants';

type Validator = (val: unknown) => string | undefined;

export type VariableValue = string | number | boolean | string[] | Record<string, string> | null | undefined;

interface TemplateVariable {
  name: string;
  value?: VariableValue;
}

interface VariableDefinition {
  name?: string;
  metadata?: { annotations?: Record<string, string> };
  schema?: { openAPIV3Schema?: { type?: string } };
}

interface UITemplate {
  spec?: { variables?: VariableDefinition[] };
}

// props the ui-templates Variable component passes to a toboggan.md/component formatter
// a prop the formatter does not declare falls through to its root element
export const TEMPLATE_FORMATTER_PROPS = {
  value: {
    type:    [String, Array, Object, Boolean, Number] as PropType<VariableValue>,
    default: null
  },
  mode: {
    type:    String,
    default: _CREATE
  },
  label: {
    type:    String,
    default: ''
  },
  // set to the global value when the formatter is a per-resource override
  placeholder: {
    type:    [String, Array, Object, Boolean, Number] as PropType<VariableValue>,
    default: null
  },
  required: {
    type:    Boolean,
    default: false
  },
  rules: {
    type:    Array as PropType<Validator[]>,
    default: () => []
  },
  variableDefinition: {
    type:    Object as PropType<VariableDefinition>,
    default: () => ({})
  },
  uitemplate: {
    type:    Object as PropType<UITemplate>,
    default: () => ({})
  },
  globalVariableConfiguration: {
    type:    Array as PropType<TemplateVariable[]>,
    default: () => []
  },
  resourceConfiguration: {
    type:    Object as PropType<Record<string, unknown>>,
    default: () => ({})
  },
  registerBeforeHook: {
    type:    Function,
    default: () => {}
  },
  registerAfterHook: {
    type:    Function,
    default: () => {}
  },
};

interface FormatterProps {
  variableDefinition: VariableDefinition;
  uitemplate: UITemplate;
  globalVariableConfiguration: TemplateVariable[];
}

// template variable names the formatters read
export const TEMPLATE_VARIABLES = {
  CLOUD_CREDENTIAL: 'cloudCredential',
  REGION:           'region',
  VPC:              'vpcId',
};

const TOGGLED_BY = 'toboggan.md/toggled-by';

// Canonical publishes the Ubuntu AMIs
const CANONICAL_OWNER_ID = '099720109477';

/**
 * value of a global template variable
 * undefined while one of its toboggan.md/toggled-by variables is off: a hidden variable keeps its last value
 */
export function globalValue(props: FormatterProps, name: string): VariableValue {
  const globals = props.globalVariableConfiguration || [];
  const definition = (props.uitemplate?.spec?.variables || []).find((v) => v.name === name);
  const toggles = (definition?.metadata?.annotations?.[TOGGLED_BY] || '').split(',').map((n) => n.trim()).filter((n) => !!n);

  if (toggles.some((toggle) => !globals.find((v) => v.name === toggle)?.value)) {
    return undefined;
  }

  return globals.find((v) => v.name === name)?.value;
}

// a variable with an array schema selects several values
export function isArrayVariable(props: FormatterProps): boolean {
  return props.variableDefinition?.schema?.openAPIV3Schema?.type === 'array';
}

// the selection without ids that are no longer offered; undefined when nothing was dropped
export function prunedSelection(value: VariableValue, ids: string[], multiple: boolean): string | string[] | undefined {
  if (!value) {
    return undefined;
  }

  if (multiple) {
    const selected = value as string[];
    const kept = selected.filter((id) => ids.includes(id));

    return kept.length === selected.length ? undefined : kept;
  }

  return ids.includes(value as string) ? undefined : '';
}

/**
 * EC2 describe* results for the cloud credential and region selected in the template
 * loaded is true once a request for the current credential and region has succeeded
 */
export function useEc2List<T>(props: FormatterProps, cmd: string): {
  items: Ref<T[]>;
  loading: Ref<boolean>;
  loaded: Ref<boolean>;
  error: Ref<string>;
  } {
  const store = useStore();
  const items = ref<T[]>([]) as Ref<T[]>;
  const loading = ref(false);
  const loaded = ref(false);
  const error = ref('');
  const credentialId = computed(() => globalValue(props, TEMPLATE_VARIABLES.CLOUD_CREDENTIAL));
  const region = computed(() => globalValue(props, TEMPLATE_VARIABLES.REGION));
  let request = 0;

  watch([credentialId, region], async([cloudCredentialId, regionName]) => {
    const current = ++request;

    items.value = [];
    loaded.value = false;
    error.value = '';

    if (!cloudCredentialId || !regionName) {
      return;
    }

    loading.value = true;

    try {
      const client = await store.dispatch('aws/ec2', { region: regionName, cloudCredentialId });
      const out: T[] = await store.dispatch('aws/depaginateList', { client, cmd });

      if (current === request) {
        items.value = out || [];
        loaded.value = true;
      }
    } catch (e) {
      if (current === request) {
        error.value = stringify(e);
      }
    } finally {
      if (current === request) {
        loading.value = false;
      }
    }
  }, { immediate: true });

  return {
    items, loading, loaded, error
  };
}

// newest Canonical Ubuntu LTS AMI in the client's region, trying newer releases first
export async function latestUbuntuAmi(store: Store<unknown>, client: unknown): Promise<string | null> {
  for ( const namePattern of UBUNTU_LTS_AMI_NAME_PATTERNS ) {
    const images: Array<{ ImageId?: string; CreationDate?: string }> = await store.dispatch('aws/depaginateList', {
      client,
      cmd: 'describeImages',
      key: 'Images',
      opt: {
        Owners:  [CANONICAL_OWNER_ID],
        Filters: [
          { Name: 'name', Values: [namePattern] },
          { Name: 'architecture', Values: ['x86_64'] },
          { Name: 'root-device-type', Values: ['ebs'] },
          { Name: 'virtualization-type', Values: ['hvm'] },
          { Name: 'state', Values: ['available'] },
        ],
      },
    });

    const latest = (images || [])
      .filter((image) => !!image.ImageId && !!image.CreationDate)
      .sort((a, b) => (b.CreationDate as string).localeCompare(a.CreationDate as string))[0];

    if ( latest?.ImageId ) {
      return latest.ImageId;
    }
  }

  return null;
}
