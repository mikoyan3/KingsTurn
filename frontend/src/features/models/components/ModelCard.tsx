import { useId, type ReactElement, type ReactNode } from 'react'
import type { Model } from '../api.ts'
import { AccessCheckText } from './AccessCheckText.tsx'
import { PriceText } from './PriceText.tsx'
import { ModelBadge } from '@/shared/components/ModelBadge.tsx'
import { Term } from '@/shared/components/Term.tsx'

/**
 * One Model of the lineup as a card (research design §33.18): its badge in the Model's fill, its display
 * name, what it is in one muted line, then key–value rows in Final mix's table style, and its deployment
 * name at the foot, the one place every Model's deployment is shown in full (§33.6).
 */
export function ModelCard({ model }: Readonly<{ model: Model }>): ReactElement {
  const nameId = useId()
  const naming = {
    model: model.deployment,
    model_display_name: model.display_name,
    model_short_name: model.short_name,
  }
  return (
    <article aria-labelledby={nameId} className="glass-panel flex h-full flex-col gap-4 p-5.5">
      <div className="flex items-center gap-3">
        <ModelBadge model={naming} />
        <div className="min-w-0">
          <h3 id={nameId} className="text-lg font-semibold wrap-anywhere">
            {model.display_name}
          </h3>
          <p className="text-sm text-muted-foreground">{whatItIs(model)}</p>
        </div>
      </div>
      <dl className="grid grid-cols-[auto_1fr] text-sm">
        <Row
          name={
            <Term
              exact="Tool-call protocol"
              note="native: the Provider's own function calling; text: a block in the reply that KingsTurn reads."
            >
              How it asks for tools
            </Term>
          }
        >
          {model.protocols
            .map((protocol) =>
              protocol === 'native' ? nativeLabel(model.max_native_tools) : protocol,
            )
            .join(', ')}
        </Row>
        <Row
          name={
            <Term
              exact="Model-access check"
              note="A by-hand run that checks the Model answers, calls a Tool and reads a text Turn."
            >
              Last check
            </Term>
          }
        >
          <AccessCheckText check={model.access_check} />
        </Row>
        <Row name="Price per 1M tokens (in / out)">
          <PriceText price={model.price} />
        </Row>
      </dl>
      <p className="mt-auto text-sm text-muted-foreground">
        <span>Deployment:</span>{' '}
        <span className="font-mono text-foreground">{model.deployment}</span>
      </p>
    </article>
  )
}

/** A key–value row in Final mix's `.diff` style: a 1px line above, the key muted. */
function Row({ name, children }: Readonly<{ name: ReactNode; children: ReactNode }>): ReactElement {
  return (
    <div className="col-span-2 grid grid-cols-subgrid border-t border-glass-border py-2.25">
      <dt className="pr-3 text-muted-foreground">{name}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  )
}

/** "Reasoning · tier 2 · OpenAI": the reasoning mode, the Tier and the family, in sentence case. */
function whatItIs(model: Model): string {
  return `${model.reasoning ? 'Reasoning' : 'Non-reasoning'} · tier ${String(model.tier)} · ${model.family}`
}

/**
 * `native`, with the most tools the Provider lets the Model be offered under it when that is limited
 * (Llama on Foundry: one). A native Harness version with more Tools aborts every Turn.
 */
function nativeLabel(maxTools: number | null): string {
  if (maxTools === null) return 'native'
  return `native (${maxTools === 1 ? 'one tool' : `${String(maxTools)} tools`} at most)`
}
