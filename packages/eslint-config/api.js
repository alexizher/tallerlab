import boundaries from 'eslint-plugin-boundaries';
import base from './index.js';

// Capas hexagonales de cada módulo. Entre módulos solo
// se habla por eventos del outbox; el archivo index.ts de cada módulo no se
// clasifica y queda como su superficie pública.
const elements = [
  { type: 'shared-domain', pattern: 'src/shared/domain/**' },
  { type: 'shared', pattern: 'src/shared/**' },
  { type: 'domain', pattern: 'src/modules/*/domain/**', capture: ['module'] },
  { type: 'application', pattern: 'src/modules/*/application/**', capture: ['module'] },
  { type: 'infrastructure', pattern: 'src/modules/*/infrastructure/**', capture: ['module'] },
  { type: 'http', pattern: 'src/modules/*/http/**', capture: ['module'] },
];

const sameModule = { module: '{{ from.element.captured.module }}' };

/** @param {string} type @param {Record<string, string>} [captured] */
const to = (type, captured) => ({ to: { element: captured ? { type, captured } : { type } } });

export default [
  ...base,
  {
    files: ['src/**/*.ts'],
    plugins: { boundaries },
    settings: {
      'boundaries/elements': elements,
      'import/resolver': { typescript: { alwaysTryTypes: true } },
    },
    rules: {
      'boundaries/dependencies': [
        'error',
        {
          default: 'disallow',
          policies: [
            { from: { element: { type: 'shared-domain' } }, allow: [to('shared-domain')] },
            { from: { element: { type: 'shared' } }, allow: [to('shared'), to('shared-domain')] },
            {
              from: { element: { type: 'domain' } },
              allow: [to('shared-domain'), to('domain', sameModule)],
            },
            {
              from: { element: { type: 'application' } },
              allow: [to('shared-domain'), to('domain', sameModule), to('application', sameModule)],
            },
            {
              from: { element: { type: 'infrastructure' } },
              allow: [
                to('shared'),
                to('shared-domain'),
                to('domain', sameModule),
                to('application', sameModule),
                to('infrastructure', sameModule),
              ],
            },
            {
              from: { element: { type: 'http' } },
              allow: [
                to('shared'),
                to('shared-domain'),
                to('domain', sameModule),
                to('application', sameModule),
                to('http', sameModule),
              ],
            },
          ],
        },
      ],
    },
  },
];
