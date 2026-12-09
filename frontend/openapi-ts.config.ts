import { defineConfig } from '@hey-api/openapi-ts'

// The generated API contract (ADR-0030). `npm run generate:api` dumps the backend's OpenAPI
// document to openapi.json and runs this: one Zod schema per schema the document defines, each
// with its TypeScript type inferred from it (`zGameResponse` and `GameResponse`), and no HTTP
// client (src/shared/api/client.ts is ours). The output is committed; CI regenerates it and fails
// on a difference. Never edit it by hand.
export default defineConfig({
  input: './openapi.json',
  output: {
    path: './src/shared/api/generated',
    postProcess: ['prettier'],
  },
  plugins: [
    {
      name: 'zod',
      definitions: { types: { infer: { name: '{{name}}', case: 'PascalCase' } } },
      requests: false,
      responses: false,
      // The contract says ISO 8601; Pydantic writes UTC as `Z`, but an offset is just as valid.
      dates: { offset: true },
    },
  ],
})
