import { createColumnHelper } from '@tanstack/react-table'
import type { Experiment } from '../api.ts'
import type { DataTableColumns, DataTableFeatures } from '@/shared/components/dataTableFeatures.ts'
import { offeredToolsText } from '@/shared/lib/toolNames.ts'

type Agent = Experiment['agents'][number]

const column = createColumnHelper<DataTableFeatures, Agent>()

/** The columns of the Agents and their setups: each Agent is a Model plus a Harness version (CONTEXT.md). */
export const agentColumns: DataTableColumns<Agent> = column.columns([
  column.accessor('name', {
    header: 'Agent',
    enableSorting: false,
    meta: { isRowHeader: true, cellClassName: 'font-medium' },
  }),
  column.accessor('model', {
    header: 'Model',
    enableSorting: false,
    meta: { cellClassName: 'font-mono' },
  }),
  column.accessor((agent) => agent.harness_version.name, {
    id: 'harness_version',
    header: 'AI setup',
    enableSorting: false,
  }),
  column.accessor((agent) => offeredToolsText(agent.harness_version), {
    id: 'tools',
    header: 'Tools',
    enableSorting: false,
  }),
  column.accessor((agent) => agent.harness_version.tool_call_protocol, {
    id: 'protocol',
    header: 'Tool-call protocol',
    enableSorting: false,
  }),
])
