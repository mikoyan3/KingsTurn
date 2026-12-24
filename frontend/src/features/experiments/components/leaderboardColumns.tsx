import { createColumnHelper } from '@tanstack/react-table'
import type { LeaderboardRow } from '../api.ts'
import { formatRating, formatRecord } from '../resultsFormat.ts'
import type { DataTableColumns, DataTableFeatures } from '@/shared/components/dataTableFeatures.ts'
import { formatDecimal, formatTurnCost } from '@/shared/lib/format.ts'
import { agentName } from '@/shared/lib/modelNames.ts'

const column = createColumnHelper<DataTableFeatures, LeaderboardRow>()

const NUMERIC = { cellClassName: 'tabular-nums text-right whitespace-nowrap' }

/** Which end of a column the first click on its header shows on top: the better one. */
type FirstSort = 'highest' | 'lowest'

/**
 * A sortable numeric column (product design §5): its better end first on the first click (the
 * lowest for losses, errors, cost and latency), a missing value (nothing to divide by) last and
 * shown as a dash.
 */
function numberColumn(
  id: string,
  header: string,
  value: (row: LeaderboardRow) => number | null,
  digits: number,
  firstSort: FirstSort,
) {
  return column.accessor((row) => value(row) ?? undefined, {
    id,
    header,
    sortFn: 'basic',
    sortDescFirst: firstSort === 'highest',
    sortUndefined: 'last',
    cell: (info) => formatDecimal(info.getValue(), digits),
    meta: NUMERIC,
  })
}

/**
 * The leaderboard's columns (#31, product design §5), in display order. Rates carry their unit in
 * the header: per 100 moves, per 100 Turns, or per Turn.
 */
export const leaderboardColumns: DataTableColumns<LeaderboardRow> = column.columns([
  column.accessor((row) => agentName(row.agent), {
    id: 'agent',
    header: 'Agent',
    enableSorting: false,
    meta: { isRowHeader: true, cellClassName: 'min-w-28 font-medium' },
  }),
  column.accessor((row) => row.score, {
    id: 'record',
    header: 'W–D–L',
    enableSorting: false, // the Score column sorts the same way
    cell: (info) => formatRecord(info.row.original),
    meta: NUMERIC,
  }),
  numberColumn('score', 'Score', (row) => row.score, 1, 'highest'),
  column.accessor((row) => row.rating.rating, {
    id: 'rating',
    header: 'Rating (95% interval)',
    sortFn: 'basic',
    sortDescFirst: true,
    cell: (info) => {
      const { rating, lower, upper, is_provisional } = info.row.original.rating
      return (
        <>
          {`${formatRating(rating)} (${formatRating(lower)}–${formatRating(upper)})`}
          {is_provisional && (
            <>
              {' '}
              <span className="text-xs text-muted-foreground">provisional</span>
            </>
          )}
        </>
      )
    },
    meta: NUMERIC,
  }),
  numberColumn('accuracy', 'Accuracy', (row) => row.accuracy, 1, 'highest'),
  numberColumn('acpl', 'Avg centipawn loss', (row) => row.average_centipawn_loss, 1, 'lowest'),
  numberColumn(
    'blunders',
    'Blunders / 100 moves',
    (row) => row.blunders_per_100_moves,
    1,
    'lowest',
  ),
  numberColumn(
    'illegal',
    'Illegal attempts / 100 turns',
    (row) => row.illegal_move_attempts_per_100_turns,
    1,
    'lowest',
  ),
  numberColumn(
    'malformed',
    'Malformed calls / 100 turns',
    (row) => row.malformed_tool_calls_per_100_turns,
    1,
    'lowest',
  ),
  numberColumn('forfeits', 'Forfeits', (row) => row.forfeits, 0, 'lowest'),
  numberColumn('tool_calls', 'Tool calls / turn', (row) => row.tool_calls_per_turn, 2, 'highest'),
  column.accessor(
    (row) => (row.cost_per_move_usd === null ? undefined : Number(row.cost_per_move_usd)),
    {
      id: 'cost',
      header: 'Cost / move',
      sortFn: 'basic',
      sortDescFirst: false,
      sortUndefined: 'last',
      cell: (info) => {
        const cost = info.getValue()
        return cost === undefined ? '—' : formatTurnCost(cost)
      },
      meta: NUMERIC,
    },
  ),
  numberColumn('latency', 'Latency / turn (ms)', (row) => row.latency_per_turn_ms, 0, 'lowest'),
])
