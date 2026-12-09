import { describe, expect, it } from 'vitest'

import { isAppFrame, isAppUrl } from './sender'

describe('isAppUrl with a packaged renderer', () => {
  const entry = 'file:///opt/GBM%20Core/renderer/index.html'

  it('trusts the entry page, whatever its hash or query', () => {
    expect(isAppUrl(entry, entry)).toBe(true)
    expect(isAppUrl(`${entry}?tab=1#/clients`, entry)).toBe(true)
  })

  it('trusts the entry page when Chromium encodes the path differently', () => {
    expect(isAppUrl('file:///opt/GBM Core/renderer/index%2Ehtml', entry)).toBe(true)
  })

  it.each([
    'file:///opt/GBM%20Core/renderer/other.html',
    'file:///tmp/index.html',
    'file://attacker/opt/GBM%20Core/renderer/index.html',
    'https://example.com/opt/GBM%20Core/renderer/index.html',
    'data:text/html,hola',
    'about:blank',
    'file:///opt/%E0%A4%A',
    ''
  ])('rejects %j', (url) => {
    expect(isAppUrl(url, entry)).toBe(false)
  })
})

describe('isAppUrl with the dev server', () => {
  const entry = 'http://localhost:5173'

  it('trusts any page of the dev server origin', () => {
    expect(isAppUrl('http://localhost:5173/', entry)).toBe(true)
    expect(isAppUrl('http://localhost:5173/clients', entry)).toBe(true)
  })

  it.each([
    'http://localhost:4000/',
    'https://localhost:5173/',
    'http://localhost.evil.com:5173/',
    'file:///opt/renderer/index.html'
  ])('rejects %j', (url) => {
    expect(isAppUrl(url, entry)).toBe(false)
  })
})

describe('isAppFrame', () => {
  const entry = 'file:///opt/renderer/index.html'
  const mainFrame = { url: entry }

  it('trusts the top frame showing the app', () => {
    expect(isAppFrame(mainFrame, mainFrame, entry)).toBe(true)
  })

  it('rejects a subframe, even one showing the app', () => {
    expect(isAppFrame({ url: entry }, mainFrame, entry)).toBe(false)
  })

  it('rejects the top frame once it shows another page', () => {
    const foreign = { url: 'https://example.com/' }

    expect(isAppFrame(foreign, foreign, entry)).toBe(false)
  })

  it('rejects a frame that is already gone', () => {
    expect(isAppFrame(null, mainFrame, entry)).toBe(false)
  })
})
