import type { Model } from '@/features/models'

const CHECKED = { checked_on: '2026-12-03', reachable: true, native_tool_calls: true }

/** `GET /api/models`: two Models of the lineup, priced by the unverified Price table v1. */
export const lineup: readonly Model[] = [
  {
    deployment: 'gpt-4.1-mini',
    display_name: 'GPT-4.1 mini',
    short_name: 'GPT',
    family: 'OpenAI',
    tier: 1,
    reasoning: false,
    protocols: ['native', 'text'],
    max_native_tools: null,
    access_check: CHECKED,
    price: {
      price_table_version: 'v1',
      verified: false,
      input_per_million: '0.40',
      output_per_million: '1.60',
      reasoning_per_million: null,
    },
  },
  {
    deployment: 'gpt-oss-120b',
    display_name: 'GPT-OSS 120B',
    short_name: 'GPT-OSS',
    family: 'OpenAI',
    tier: 2,
    reasoning: true,
    protocols: ['native', 'text'],
    max_native_tools: null,
    access_check: CHECKED,
    price: {
      price_table_version: 'v1',
      verified: false,
      input_per_million: '0.15',
      output_per_million: '0.60',
      reasoning_per_million: null,
    },
  },
]
