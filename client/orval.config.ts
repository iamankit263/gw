import { defineConfig } from 'orval';

export default defineConfig({
  gatewayApi: {
    input: {
      target: 'http://localhost:3000/api-docs-json',
    },
    output: {
      mode: 'tags-split',
      target: 'src/api/generated/endpoints.ts',
      schemas: 'src/api/generated/model',
      client: 'react-query',
      override: {
        mutator: {
          path: './src/api/custom-instance.ts',
          name: 'customInstance',
        },
      },
    },
  },
});
