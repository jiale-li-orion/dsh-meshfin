// @vitest-environment jsdom
/** Summary tabs display only the Markdown supplied by the current navigation. */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { SummaryPreview, SummaryTitle } from '../src/client/SummaryPreview.tsx'
import { harness, t } from './fixtures.client.ts'

afterEach(cleanup)

it('shows the recorded Markdown and names the region after the summary tab', () => {
  const props = harness().props({ revision: 1, params: { summaryMarkdown: '## Recorded summary' } })
  render(<SummaryPreview {...props} t={t} />)
  expect(screen.getByRole('region', { name: 'summary.title' }).contains(
    screen.getByRole('heading', { name: 'Recorded summary', level: 2 }),
  )).toBe(true)
})

it.each([undefined, { line: 1 }])('shows the expired state without summary content', (params) => {
  render(<SummaryPreview {...harness().props({ revision: 1, params })} t={t} />)
  expect(screen.getByRole('status').textContent).toBe('summary.expired')
})

it('uses the localized title and Markdown glyph in the tab strip', () => {
  const { container } = render(<SummaryTitle t={t} />)
  expect(container.textContent).toBe('summary.title')
  expect(container.querySelector('svg[width="16"] [data-file-type-mark]')).toBeTruthy()
})

it('loads only the selected original, preserving surface order and identifying omissions', () => {
  const b = harness()
  const props = b.props({ revision: 1, params: {
    summaryMarkdown: '## Summary',
    sources: { session: { kind: 'session', sessionId: 'a/b' }, seqs: [9, 3], omitted: [3] },
  } })
  b.useResource.mockReturnValue({ status: 'live', failure: undefined, value: { label: 'user', text: '<b>plain</b>' } } as never)
  render(<SummaryPreview {...props} t={t} />)
  expect(b.useResource).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('summary.originals'))
  expect(b.useResource).toHaveBeenLastCalledWith('dsh-resource://checkpoint-source/a%2Fb/9')
  expect(screen.getByText('<b>plain</b>').tagName).toBe('PRE')
  expect(screen.queryByText('summary.omitted')).toBeNull()
  fireEvent.click(screen.getByLabelText('summary.next'))
  expect(b.useResource).toHaveBeenLastCalledWith('dsh-resource://checkpoint-source/a%2Fb/3')
  expect(screen.getByText('summary.omitted')).toBeTruthy()
  expect(screen.getByLabelText('summary.next').hasAttribute('disabled')).toBe(true)
  fireEvent.click(screen.getByLabelText('summary.previous'))
  fireEvent.click(screen.getByText('summary.back'))
  expect(screen.getByRole('heading', { name: 'Summary' })).toBeTruthy()
})

it.each(['none', 'failed', 'loading'] as const)('keeps the summary reachable when the source is %s', (status) => {
  const b = harness()
  b.useResource.mockReturnValue({ status, failure: undefined, value: undefined })
  render(<SummaryPreview {...b.props({ revision: 1, params: {
    summaryMarkdown: 'Summary',
    sources: { session: { kind: 'session', sessionId: 's' }, seqs: [1], omitted: [] },
  } })} t={t} />)
  fireEvent.click(screen.getByText('summary.originals'))
  expect(screen.getByRole('status').textContent).toBe(status === 'loading' ? 'summary.loading' : 'summary.missing')
  fireEvent.click(screen.getByText('summary.back'))
  expect(screen.getByText('Summary')).toBeTruthy()
})
