import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { queryObjects } from 'node:v8'
import * as ts from 'typescript'
import { createLanguage } from '@volar/language-core'
import { expect, it, vi } from 'vitest'
import {
  MpxVirtualCode,
  createMpxLanguagePlugin,
  getDefaultCompilerOptions,
} from '../src'

const snapshot = ts.ScriptSnapshot.fromString('<template><view /></template>')

it('releases old service script snapshots while a caller can still compare a retained version', () => {
  class OldSnapshotMarker {}
  const plugin = createMpxLanguagePlugin(
    ts,
    {},
    getDefaultCompilerOptions(),
    (name: string) => name,
    undefined,
    true,
    { serviceScriptOnly: true },
  )
  const language = createLanguage([plugin], new Map(), () => {})
  const edit = (count: number) => {
    const source = ts.ScriptSnapshot.fromString(
      `<script setup lang="ts">const count = ${count}</script>`,
    )
    const root = language.scripts.set('/counter.mpx', source, 'mpx')!.generated!
      .root
    return plugin.typescript!.getServiceScript(root)!.code.snapshot
  }
  // Let the edit loop return before counting so its stack holds no old versions.
  const createHistory = () => {
    const first = edit(0)
    let current = first
    for (let count = 1; count <= 16; count++) {
      // Each marker lives exactly as long as its generated snapshot.
      Object.assign(current, { marker: new OldSnapshotMarker() })
      const next = edit(count)
      next.getChangeRange(current)
      current = next
    }
    return { first, current }
  }
  try {
    const { first, current } = createHistory()
    const change = current.getChangeRange(first)!
    expect(change.span.length).toBe(1)
    expect(change.newLength).toBe(2)
    expect(first.getText(change.span.start, change.span.start + 1)).toBe('0')
    expect(queryObjects(OldSnapshotMarker, { format: 'count' })).toBe(1)
    expect(current.getChangeRange(first)).toBe(change)
  } finally {
    plugin.dispose()
  }
})

it('transfers fallback global types to a live file after its owner is removed', () => {
  const plugin = createMpxLanguagePlugin(
    ts,
    {},
    getDefaultCompilerOptions(),
    (name: string) => name,
    undefined,
    true,
    { serviceScriptOnly: true },
  )
  const language = createLanguage([plugin], new Map(), () => {})
  const set = (name: string) =>
    language.scripts.set(name, snapshot, 'mpx')!.generated!.root
  const text = (root: ReturnType<typeof set>) => {
    const code = plugin.typescript!.getServiceScript(root)!.code.snapshot
    return code.getText(0, code.getLength())
  }
  try {
    const first = set('/fallback-first.mpx')
    expect(text(first)).toContain('declare global')
    const second = set('/fallback-second.mpx')
    expect(text(second)).not.toContain('declare global')
    language.scripts.delete('/fallback-first.mpx')
    expect(text(second)).toContain('declare global')
    const recreated = set('/fallback-first.mpx')
    expect(text(recreated)).not.toContain('declare global')
    language.scripts.delete('/fallback-second.mpx')
    expect(text(recreated)).toContain('declare global')
  } finally {
    plugin.dispose()
  }
})

it('removes private service-only files even without dependency watching', () => {
  const options = getDefaultCompilerOptions()
  options.__setupedGlobalTypes = true
  const plugin = createMpxLanguagePlugin(
    ts,
    {},
    options,
    (name: string) => name,
    undefined,
    false,
    { serviceScriptOnly: true },
  )
  const language = createLanguage([plugin], new Map(), () => {})
  try {
    const first = language.scripts.set('/private.mpx', snapshot, 'mpx')!
      .generated!.root
    language.scripts.delete('/private.mpx')
    const second = language.scripts.set('/private.mpx', snapshot, 'mpx')!
      .generated!.root
    expect(second).not.toBe(first)
  } finally {
    plugin.dispose()
  }
})

it('runs custom plugin cleanup in projects without dependency watching', () => {
  const options = getDefaultCompilerOptions()
  options.__setupedGlobalTypes = true
  const disposeFile = vi.fn()
  const dispose = vi.fn()
  options.plugins.push(() => ({ name: 'lifecycle-test', disposeFile, dispose }))
  const plugin = createMpxLanguagePlugin(
    ts,
    {},
    options,
    (name: string) => name,
  )
  const language = createLanguage([plugin], new Map(), () => {})
  language.scripts.set('/custom.mpx', snapshot, 'mpx')
  language.scripts.delete('/custom.mpx')
  plugin.dispose()
  expect(disposeFile.mock.calls).toEqual([['/custom.mpx']])
  expect(dispose).toHaveBeenCalledTimes(1)
})

it('invalidates application consumers when a packages entry changes its manifest', async () => {
  const root = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), 'mpx-app-consumers-')),
  )
  const nested = path.join(root, 'nested')
  fs.mkdirSync(nested)
  const manifest = path.join(nested, 'package.json')
  fs.writeFileSync(manifest, '{"main":"other.mpx"}')
  fs.writeFileSync(
    path.join(nested, 'other.mpx'),
    '<template><view /></template>',
  )
  const plugin = createMpxLanguagePlugin(
    ts,
    { configFilePath: path.join(root, 'tsconfig.json') },
    getDefaultCompilerOptions(),
    (name: string) => name,
    undefined,
    true,
  )
  const roots = new Map<string, MpxVirtualCode>()
  const ctx = {
    getAssociatedScript: (name: string) => {
      const code = roots.get(name)
      return code && { generated: { root: code } }
    },
  } as Parameters<NonNullable<typeof plugin.createVirtualCode>>[3]
  const add = (name: string, source: string) => {
    fs.writeFileSync(name, source)
    const code = plugin.createVirtualCode!(
      name,
      'mpx',
      ts.ScriptSnapshot.fromString(source),
      ctx,
    )!
    roots.set(name, code)
    return code
  }
  try {
    add(
      path.join(root, 'app.mpx'),
      '<script type="application/json">{"packages":["./nested"],"usingComponents":{"outer":"./panel"}}</script>',
    )
    add(
      path.join(nested, 'app.mpx'),
      '<script type="application/json">{"usingComponents":{"inner":"./panel"}}</script>',
    )
    const unrelated = path.join(root, 'other-page.mpx')
    add(unrelated, '<template><view /></template>')
    const page = path.join(nested, 'page.mpx')
    const code = add(page, '<template><view /></template>')
    expect(code.sfc.application?.fileName).toBe(path.join(nested, 'app.mpx'))
    const changed = new Set<string>()
    plugin.getExternalFilesVersion(undefined, name => changed.add(name))
    changed.clear()
    fs.writeFileSync(manifest, '{"main":"app.mpx"}')
    await vi.waitFor(
      () => {
        plugin.getExternalFilesVersion(undefined, name => changed.add(name))
        expect(changed.has(page)).toBe(true)
      },
      { timeout: 4000 },
    )
    expect(changed.has(unrelated)).toBe(false)
    plugin.updateVirtualCode!(page, code, snapshot, ctx)
    expect(code.sfc.application?.fileName).toBe(path.join(root, 'app.mpx'))
  } finally {
    plugin.dispose()
    fs.rmSync(root, { recursive: true, force: true })
  }
})

it('collects disposed MpxVirtualCode instances across template compilation, app subscriptions, and retained service snapshots', async () => {
  // Let any async FSWatcher close handles from earlier tests finish tearing down.
  await new Promise(resolve => setTimeout(resolve, 50))
  expect(queryObjects(MpxVirtualCode, { format: 'count' })).toBe(0)

  const options = getDefaultCompilerOptions()
  options.__setupedGlobalTypes = true
  const appFile = '/gc-test/app.mpx'
  const pageFile = '/gc-test/pages/index.mpx'
  const appSource = ts.ScriptSnapshot.fromString(
    '<script type="application/json">{"usingComponents":{"panel":"../panel.mpx"}}</script>',
  )
  const pageSource = ts.ScriptSnapshot.fromString(
    '<template><view wx:if="{{ ok }}">{{ msg }}</view></template>\n<script lang="ts">createComponent({ data: { ok: true, msg: "hi" } })</script>\n<script type="application/json">{"usingComponents":{"panel":"../panel.mpx"}}</script>',
  )
  const plugin = createMpxLanguagePlugin(
    ts,
    { configFilePath: '/gc-test/tsconfig.json' },
    options,
    (name: string) => name,
    undefined,
    false,
    { serviceScriptOnly: true },
  )
  const language = createLanguage([plugin], new Map(), () => {})
  let retainedSnapshot: ts.IScriptSnapshot | undefined
  try {
    const setupAndDeletePage = () => {
      language.scripts.set(appFile, appSource, 'mpx')
      const pageScript = language.scripts.set(pageFile, pageSource, 'mpx')!
      const root = pageScript.generated!.root as MpxVirtualCode
      // Trigger template compilation, app signal subscription, and embedded snapshot creation.
      expect(root.sfc.usingComponents?.has('panel')).toBe(true)
      expect(root.sfc.resolvedUsingComponents?.result).toBeDefined()
      retainedSnapshot =
        plugin.typescript!.getServiceScript(root)!.code.snapshot
      expect(retainedSnapshot.getLength()).toBeGreaterThan(0)
      language.scripts.delete(pageFile)
    }
    setupAndDeletePage()
    // @vue/compiler-core currentOptions, alien-signals deps, and retained snapshots must not pin page.
    expect(queryObjects(MpxVirtualCode, { format: 'count' })).toBe(1)

    language.scripts.delete(appFile)
    plugin.dispose()
    expect(queryObjects(MpxVirtualCode, { format: 'count' })).toBe(0)
    expect(
      retainedSnapshot!.getText(0, retainedSnapshot!.getLength()),
    ).toContain('export default __VLS_self')
  } finally {
    plugin.dispose()
  }
})

it('skips template codegen and JSON imports in outline mode and promotes cleanly to full mode', () => {
  const options = getDefaultCompilerOptions()
  options.__setupedGlobalTypes = true
  let outline = true
  const plugin = createMpxLanguagePlugin(
    ts,
    { configFilePath: '/outline-test/tsconfig.json' },
    options,
    (name: string) => name,
    undefined,
    false,
    { serviceScriptOnly: true, isOutlineFile: () => outline },
  )
  const language = createLanguage([plugin], new Map(), () => {})
  const readServiceText = (fileName: string, sourceText: string) => {
    const sourceScript = language.scripts.set(
      fileName,
      ts.ScriptSnapshot.fromString(sourceText),
      'mpx',
    )!
    const root = sourceScript.generated!.root as MpxVirtualCode
    const snap = plugin.typescript!.getServiceScript(root)!.code.snapshot
    return snap.getText(0, snap.getLength())
  }
  const promoteAndRead = (fileName: string, sourceText: string) => {
    outline = false
    const existing = language.scripts.get(fileName)!
    existing.isAssociationDirty = true
    const next = language.scripts.set(
      fileName,
      ts.ScriptSnapshot.fromString(sourceText),
      'mpx',
    )!
    const snap = plugin.typescript!.getServiceScript(next.generated!.root)!.code
      .snapshot
    return snap.getText(0, snap.getLength())
  }
  try {
    const optionsSource = `<template><view>{{ brokenExpr }}</view></template>
<script lang="ts">
createComponent({
  properties: { title: { type: String } },
  methods: { ping() { return 'pong' } },
})
</script>
<script type="application/json">{"usingComponents":{"panel":"./panel"}}</script>`
    outline = true
    const optionsOutlineText = readServiceText(
      '/outline-test/options.mpx',
      optionsSource,
    )
    expect(optionsOutlineText).toContain('export default __VLS_self')
    expect(optionsOutlineText).not.toContain('brokenExpr')
    expect(optionsOutlineText).not.toContain('./panel')
    expect(optionsOutlineText).not.toContain('__VLS_templateContext')
    // Raw options literal must appear once (no duplicate properties/methods AST).
    expect(optionsOutlineText.match(/methods:\s*\{\s*ping\(\)/g)).toHaveLength(
      1,
    )

    const optionsFullText = promoteAndRead(
      '/outline-test/options.mpx',
      optionsSource,
    )
    expect(optionsFullText).toContain('brokenExpr')
    expect(optionsFullText).toContain('./panel')
    expect(optionsFullText).toContain('__VLS_templateContext')

    const setupSource = `<template><view>{{ missingRef }}</view></template>
<script setup lang="ts">
defineOptions({ properties: { count: Number } })
const props = defineProps<{ label: string }>()
defineExpose({ props })
</script>
<script type="application/json">{"usingComponents":{"badge":"./badge"}}</script>`
    outline = true
    const setupOutlineText = readServiceText(
      '/outline-test/setup.mpx',
      setupSource,
    )
    expect(setupOutlineText).toContain('export default __VLS_self')
    expect(setupOutlineText).not.toContain('missingRef')
    expect(setupOutlineText).not.toContain('./badge')
    expect(
      setupOutlineText.match(/properties:\s*\{\s*count:\s*Number\s*\}/g),
    ).toHaveLength(1)

    const setupFullText = promoteAndRead('/outline-test/setup.mpx', setupSource)
    expect(setupFullText).toContain('missingRef')
    expect(setupFullText).toContain('./badge')
  } finally {
    plugin.dispose()
  }
})

it('shares missing app lookups within a graph while preserving live associations and the next graph', () => {
  const root = '/mpx-application-lookup-test'
  const plugin = createMpxLanguagePlugin(
    ts,
    { configFilePath: root + '/tsconfig.json' },
    getDefaultCompilerOptions(),
    (name: string) => name,
  )
  const roots = new Map<string, MpxVirtualCode>()
  const associated = vi.fn((name: string) => {
    const code = roots.get(name)
    return code && { generated: { root: code } }
  })
  const ctx = { getAssociatedScript: associated } as Parameters<
    NonNullable<typeof plugin.createVirtualCode>
  >[3]
  const add = (name: string, source: string) => {
    const code = plugin.createVirtualCode!(
      name,
      'mpx',
      ts.ScriptSnapshot.fromString(source),
      ctx,
    )!
    roots.set(name, code)
    return code
  }
  try {
    add(root + '/app.mpx', '<script type="application/json">{}</script>')
    const pages = ['/pages/first.mpx', '/pages/second.mpx'].map(
      name => root + name,
    )
    plugin.withComponentFileStats(() =>
      pages.forEach(name => add(name, '<template><view /></template>')),
    )
    expect(
      associated.mock.calls.filter(
        ([name]) => name === root + '/pages/app.mpx',
      ),
    ).toHaveLength(1)
    expect(
      associated.mock.calls.filter(([name]) => name === root + '/app.mpx'),
    ).toHaveLength(2)
    add(root + '/pages/app.mpx', '<script type="application/json">{}</script>')
    plugin.withComponentFileStats(() => {
      for (const name of pages) {
        const code = roots.get(name)!
        plugin.updateVirtualCode!(name, code, snapshot, ctx)
        expect(code.sfc.application?.fileName).toBe(root + '/pages/app.mpx')
      }
    })
  } finally {
    plugin.dispose()
  }
})
