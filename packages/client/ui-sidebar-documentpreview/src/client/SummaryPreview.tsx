/** Transient Markdown read from a compaction event by its Chat row. */
import { useState } from 'react'
import { sourceAddress, type CheckpointSources } from './checkpoint-source.ts'
import styles from './SummaryPreview.module.css'
import {
  FileTypeIcon, MarkdownText, IconChevronLeftOutlineRegular, IconChevronRightOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import css from './TextPreview.module.css'
import markdown from './markdown/MarkdownBody.module.css'

type SummaryProps = PropsRuntime<'sidebar.right.pane.tab'> & PropsLocale<'documentMarkdown'>

/**
 * @param props - Current tab navigation and the resource reader.
 * @returns The checkpoint with its transient source picker, or a reload notice.
 */
export function SummaryPreview({ useTabInfo, useResource, t }: SummaryProps) {
  const { tab } = useTabInfo()
  const params = tab.navigation.params
  if (!params || !('summaryMarkdown' in params)) return (
    <section className={css.body} aria-label={t('summary.title')} data-compaction-preview>
      <p className={css.statusLine} role="status">{t('summary.expired')}</p>
    </section>
  )
  return <Checkpoint key={tab.contentId} text={params.summaryMarkdown} sources={params.sources} useResource={useResource} t={t} />
}

type ReaderProps = Pick<SummaryProps, 'useResource' | 't'>

function Checkpoint({ text, sources, useResource, t }: ReaderProps & {
  text: string
  sources: CheckpointSources | undefined
}) {
  const [position, setPosition] = useState<number | null>(null)
  const seq = position === null ? undefined : sources?.seqs[position]
  const reading = seq !== undefined && position !== null && sources !== undefined
  return <section className={css.preview} aria-label={t('summary.title')} data-compaction-preview>
    {sources && <div className={styles.toolbar}>
      <button type="button" className={styles.switcher} onClick={() => setPosition(reading ? null : 0)}>
        {reading ? <><IconChevronLeftOutlineRegular />{t('summary.back')}</> : <>
          {t('summary.originals')}<span className={styles.count}>{sources.seqs.length}</span><IconChevronRightOutlineRegular />
        </>}
      </button>
      {reading && <div className={styles.pager}>
        <button type="button" aria-label={t('summary.previous')} disabled={position === 0}
          onClick={() => setPosition(position - 1)}><IconChevronLeftOutlineRegular /></button>
        <form className={styles.jump} onSubmit={(event) => {
          event.preventDefault()
          const target = Number(new FormData(event.currentTarget).get('position'))
          if (Number.isSafeInteger(target) && target >= 1 && target <= sources.seqs.length) setPosition(target - 1)
        }}>
          <input key={position} name="position" type="number" inputMode="numeric" aria-label={t('summary.position')}
            min={1} max={sources.seqs.length} required defaultValue={position + 1}
            onFocus={(event) => { event.currentTarget.select() }}
            onBlur={(event) => { event.currentTarget.value = String(position + 1) }} />
          <span>/ {sources.seqs.length}</span>
        </form>
        <button type="button" aria-label={t('summary.next')} disabled={position === sources.seqs.length - 1}
          onClick={() => setPosition(position + 1)}><IconChevronRightOutlineRegular /></button>
      </div>}
    </div>}
    <div className={css.body} key={seq ?? 'summary'}>
      {reading
        ? <Source seq={seq} sources={sources} useResource={useResource} t={t} />
        : <div className={markdown.document} data-document-markdown>
          <MarkdownText text={text} labels={{
            code: { copyLabel: t('code.copy'), copiedLabel: t('code.copied'), toolbarLabels: {
              codeLabel: t('codeBlock.title'), wrapLabel: t('codeBlock.wrap'), unwrapLabel: t('codeBlock.unwrap'),
            } }, footnotes: t('footnotes'),
          }} />
        </div>}
    </div>
  </section>
}

function Source({ seq, sources, useResource, t }: ReaderProps & { seq: number; sources: CheckpointSources }) {
  const resource = useResource<'checkpoint-source'>(sourceAddress(sources.session, seq))
  const original = resource.value
  if (!original) return <p className={css.statusLine} role="status">
    {resource.status === 'loading' ? t('summary.loading') : t('summary.missing')}
  </p>
  return <article className={styles.original} data-kind={original.label}>
    <header><strong>{t(`summary.${original.label}`)}</strong><span>#{seq}</span></header>
    {sources.omitted.includes(seq) && <p className={styles.omitted}>{t('summary.omitted')}</p>}
    <pre>{original.text}</pre>
  </article>
}

/** @param props - current locale.
 * @returns the Markdown tab icon and localized summary title.
 */
export function SummaryTitle({ t }: PropsLocale<'documentMarkdown'>) {
  return <><FileTypeIcon kind="markdown" size={16} className={css.titleIcon} />{t('summary.title')}</>
}
