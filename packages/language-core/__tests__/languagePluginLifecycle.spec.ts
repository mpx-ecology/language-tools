import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { queryObjects } from 'node:v8'
import * as CompilerDOM from '@vue/compiler-dom'
import * as ts from 'typescript'
import { createLanguage, isHoverEnabled } from '@volar/language-core'
import { expect, it, vi } from 'vitest'
import {
  MpxVirtualCode,
  createMpxLanguagePlugin,
  createPlugins,
  createUsingComponentsPathResolver,
  decorateMpxLanguageServiceHost,
  getDefaultCompilerOptions,
  tsCodegen,
} from '../src'

const snapshot = ts.ScriptSnapshot.fromString('<template><view /></template>')

it('uses the base version only for the file whose version is already being read', () => {
  const host = {
    getScriptVersion: (file: string) => file,
  }
  const versions: string[] = []
  const getExternalFilesVersion = vi.fn(
    (file?: string, onChange?: (file: string) => void) => {
      if (file === '/page.mpx') onChange?.(file)
      return 'external'
    },
  )
  decorateMpxLanguageServiceHost(host, { getExternalFilesVersion }, file => {
    versions.push(
      host.getScriptVersion(file),
      host.getScriptVersion('/app.mpx'),
    )
  })
  expect(host.getScriptVersion('/page.mpx')).toBe('/page.mpx:external')
  expect(versions).toEqual(['/page.mpx', '/app.mpx:external'])
  getExternalFilesVersion.mockImplementationOnce(() => {
    throw new Error('failed to read dependencies')
  })
  expect(() => host.getScriptVersion('/page.mpx')).toThrow(
    'failed to read dependencies',
  )
  expect(host.getScriptVersion('/page.mpx')).toBe('/page.mpx:external')
})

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

it('collects fallback MpxVirtualCode instances including owner transfer without __setupedGlobalTypes', async () => {
  await new Promise(resolve => setTimeout(resolve, 50))
  expect(queryObjects(MpxVirtualCode, { format: 'count' })).toBe(0)

  const plugin = createMpxLanguagePlugin(
    ts,
    { configFilePath: '/fallback-gc-test/tsconfig.json' },
    getDefaultCompilerOptions(),
    (name: string) => name,
    undefined,
    false,
    { serviceScriptOnly: true },
  )
  const language = createLanguage([plugin], new Map(), () => {})
  const ownerFile = '/fallback-gc-test/owner.mpx'
  const pageCount = 24
  try {
    const setupAndDeletePages = () => {
      const read = (fileName: string) => {
        const script = language.scripts.set(fileName, snapshot, 'mpx')!
        const root = script.generated!.root as MpxVirtualCode
        expect(
          plugin.typescript!.getServiceScript(root)!.code.snapshot.getLength(),
        ).toBeGreaterThan(0)
      }
      read(ownerFile)
      for (let i = 0; i < pageCount; i++) {
        read(`/fallback-gc-test/page-${i}.mpx`)
      }
      for (let i = 0; i < pageCount; i++) {
        language.scripts.delete(`/fallback-gc-test/page-${i}.mpx`)
      }
    }
    setupAndDeletePages()
    expect(queryObjects(MpxVirtualCode, { format: 'count' })).toBe(1)

    language.scripts.delete(ownerFile)
    expect(queryObjects(MpxVirtualCode, { format: 'count' })).toBe(0)
  } finally {
    plugin.dispose()
  }
})

it('reuses generated script and snapshot when only source offsets shift in non-service-only mode', () => {
  const options = getDefaultCompilerOptions()
  options.__setupedGlobalTypes = true
  const plugin = createMpxLanguagePlugin(
    ts,
    { configFilePath: '/offset-reuse/tsconfig.json' },
    options,
    (name: string) => name,
  )
  const language = createLanguage([plugin], new Map(), () => {})
  const fileName = '/offset-reuse/page.mpx'
  const baseText =
    '<template><view>{{ value }}</view></template>\n<script setup lang="ts">\nconst value = 1\n</script>'
  try {
    const firstScript = language.scripts.set(
      fileName,
      ts.ScriptSnapshot.fromString(baseText),
      'mpx',
    )!
    const root = firstScript.generated!.root as MpxVirtualCode
    const codegen = tsCodegen.get(root.sfc)!
    const firstGenerated = codegen.getGeneratedScript()
    const firstEmbedded = plugin.typescript!.getServiceScript(root)!.code
    const firstSnapshot = firstEmbedded.snapshot
    const findMappingContaining = (
      mappings: typeof firstEmbedded.mappings,
      offset: number,
    ) =>
      mappings.find(m =>
        m.sourceOffsets.some(
          (start, index) =>
            offset >= start && offset < start + m.lengths[index],
        ),
      )

    const firstOffset = baseText.indexOf('value = 1')
    const firstMapping = findMappingContaining(
      firstEmbedded.mappings,
      firstOffset,
    )
    expect(firstMapping).toBeDefined()

    const shiftedText = '\n\n' + baseText
    const secondScript = language.scripts.set(
      fileName,
      ts.ScriptSnapshot.fromString(shiftedText),
      'mpx',
    )!
    const nextRoot = secondScript.generated!.root as MpxVirtualCode
    const secondGenerated = codegen.getGeneratedScript()
    const secondEmbedded = plugin.typescript!.getServiceScript(nextRoot)!.code
    const secondSnapshot = secondEmbedded.snapshot
    const secondOffset = shiftedText.indexOf('value = 1')
    const secondMapping = findMappingContaining(
      secondEmbedded.mappings,
      secondOffset,
    )

    expect(secondGenerated).toBe(firstGenerated)
    expect(secondSnapshot).toBe(firstSnapshot)
    expect(secondMapping).toBeDefined()
    expect(secondMapping!.sourceOffsets[0]).toBe(
      firstMapping!.sourceOffsets[0] + 2,
    )
  } finally {
    plugin.dispose()
  }
})

it('preserves incremental expression AST caching for large templates over 1,024 expressions', () => {
  const originalCreateSourceFile = ts.createSourceFile
  const createSourceFileSpy = vi.fn(originalCreateSourceFile)
  const compiler = { ...ts, createSourceFile: createSourceFileSpy }
  const options = getDefaultCompilerOptions()
  options.__setupedGlobalTypes = true
  const plugin = createMpxLanguagePlugin(
    compiler,
    { configFilePath: '/large-template/tsconfig.json' },
    options,
    (name: string) => name,
  )
  const language = createLanguage([plugin], new Map(), () => {})
  const fileName = '/large-template/index.mpx'
  const items = Array.from(
    { length: 1100 },
    (_, i) => `<view>{{ item${i}.label }}</view>`,
  ).join('\n')
  const text1 = `<template>\n${items}\n</template>`
  const needle = 'item1099.label'
  const insertAt = text1.indexOf(needle) + needle.length
  const text2 = text1.slice(0, insertAt) + 's' + text1.slice(insertAt)
  const snap1 = ts.ScriptSnapshot.fromString(text1)
  const snap2: ts.IScriptSnapshot = {
    getText: (start, end) => text2.slice(start, end),
    getLength: () => text2.length,
    getChangeRange: old =>
      old === snap1
        ? { span: { start: insertAt, length: 0 }, newLength: 1 }
        : undefined,
  }
  try {
    const first = language.scripts.set(fileName, snap1, 'mpx')!
    expect(
      plugin
        .typescript!.getServiceScript(first.generated!.root)!
        .code.snapshot.getLength(),
    ).toBeGreaterThan(0)
    createSourceFileSpy.mockClear()

    const second = language.scripts.set(fileName, snap2, 'mpx')!
    expect(
      plugin
        .typescript!.getServiceScript(second.generated!.root)!
        .code.snapshot.getLength(),
    ).toBeGreaterThan(0)
    const exprParses = createSourceFileSpy.mock.calls.filter(
      ([file]) => file === 'mpx_ast.ts',
    )
    expect(exprParses.length).toBeLessThanOrEqual(2)
  } finally {
    plugin.dispose()
  }
})

it('preserves wx:ref transforms and isolates code feature metadata across custom plugins', () => {
  const options = getDefaultCompilerOptions()
  options.__setupedGlobalTypes = true
  options.plugins.push(() => ({
    name: 'custom-ref-and-diagnostic-override',
    order: 100,
    resolveTemplateCompilerOptions(compilerOptions) {
      return {
        ...compilerOptions,
        nodeTransforms: [
          ...(compilerOptions.nodeTransforms ?? []),
          node => {
            if (node.type === 1) {
              for (const prop of node.props) {
                if (prop.type === 6 && prop.name === 'a:ref') {
                  prop.name = 'wx:ref'
                }
              }
            }
          },
        ],
      }
    },
    resolveEmbeddedCode(fileName, _sfc, code) {
      if (!fileName.endsWith('/A.mpx') || code.id !== 'script_ts') return
      for (const seg of code.content) {
        if (
          typeof seg !== 'string' &&
          seg[0] === 'title' &&
          seg[1] === 'template' &&
          typeof seg[3].verification === 'object'
        ) {
          seg[3].verification = false
        }
      }
    },
  }))
  const plugin = createMpxLanguagePlugin(
    ts,
    { configFilePath: '/custom-plugin/tsconfig.json' },
    options,
    (name: string) => name,
  )
  const language = createLanguage([plugin], new Map(), () => {})
  const consumerSource = (extra = '') =>
    `<template><grand title="{{ 14 }}" />${extra}</template>
<script setup lang="ts">const { refs } = useContext()</script>
<script type="application/json">{"usingComponents":{"grand":"./grand.mpx"}}</script>`
  try {
    language.scripts.set(
      '/custom-plugin/grand.mpx',
      ts.ScriptSnapshot.fromString(
        '<script setup lang="ts">defineProps<{ title: string }>()</script>',
      ),
      'mpx',
    )
    const scriptA = language.scripts.set(
      '/custom-plugin/A.mpx',
      ts.ScriptSnapshot.fromString(consumerSource('<view a:ref="panel" />')),
      'mpx',
    )!
    const textA = plugin
      .typescript!.getServiceScript(scriptA.generated!.root)!
      .code.snapshot.getText(
        0,
        plugin
          .typescript!.getServiceScript(scriptA.generated!.root)!
          .code.snapshot.getLength(),
      )
    expect(textA).toContain('panel')
    expect(textA).toContain('WechatMiniprogram.NodesRef')

    const scriptB = language.scripts.set(
      '/custom-plugin/B.mpx',
      ts.ScriptSnapshot.fromString(consumerSource()),
      'mpx',
    )!
    const embeddedA = plugin.typescript!.getServiceScript(
      scriptA.generated!.root,
    )!.code
    const embeddedB = plugin.typescript!.getServiceScript(
      scriptB.generated!.root,
    )!.code
    const titleOffsetA = consumerSource('<view a:ref="panel" />').indexOf(
      'title=',
    )
    const titleOffsetB = consumerSource().indexOf('title=')
    const mappingA = embeddedA.mappings.find(
      m => m.sourceOffsets[0] === titleOffsetA && m.lengths[0] === 5,
    )
    const mappingB = embeddedB.mappings.find(
      m => m.sourceOffsets[0] === titleOffsetB && m.lengths[0] === 5,
    )
    expect(mappingA?.data.verification).toBe(false)
    expect(Boolean(mappingB?.data.verification)).toBe(true)
  } finally {
    plugin.dispose()
  }
})

it('retains public MpxVirtualCode.initSnapshot compatibility across updates', () => {
  const options = getDefaultCompilerOptions()
  options.__setupedGlobalTypes = true
  const plugin = createMpxLanguagePlugin(
    ts,
    {},
    options,
    (name: string) => name,
  )
  const language = createLanguage([plugin], new Map(), () => {})
  try {
    const initial = ts.ScriptSnapshot.fromString(
      '<template><view /></template>',
    )
    const next = ts.ScriptSnapshot.fromString(
      '<template><view>next</view></template>',
    )
    const root = language.scripts.set('/init-snap.mpx', initial, 'mpx')!
      .generated!.root as MpxVirtualCode
    expect(root.initSnapshot).toBe(initial)
    language.scripts.set('/init-snap.mpx', next, 'mpx')
    expect(root.initSnapshot).toBe(initial)
    expect(root.snapshot).toBe(next)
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

it('refreshes Volar SourceMap when app.mpx changes component registrations without editing the page', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mpx-app-hover-refresh-'))
  const appFile = path.join(dir, 'app.mpx')
  const panelFile = path.join(dir, 'panel.mpx')
  const pageFile = path.join(dir, 'pages/index.mpx')
  fs.mkdirSync(path.join(dir, 'pages'), { recursive: true })

  const appMulti = `<script name="json">
module.exports = {
  usingComponents: __mpx_mode__ === 'wx'
    ? { 'app-panel': './panel.mpx?env=a' }
    : { 'app-panel': './panel.mpx?env=b' }
}
</script>`
  const appSingle = `<script name="json">
module.exports = {
  usingComponents: {
    'app-panel': './panel.mpx'
  }
}
</script>`
  const panelSrc =
    '<template><view /></template><script setup lang="ts">defineProps<{ title: string }>()</script>'
  const pageSrc =
    '<template><app-panel title="hi" /></template><script setup lang="ts"></script><script type="application/json">{}</script>'

  fs.writeFileSync(appFile, appMulti)
  fs.writeFileSync(panelFile, panelSrc)
  fs.writeFileSync(pageFile, pageSrc)

  const files = new Map<string, ts.IScriptSnapshot>([
    [appFile, ts.ScriptSnapshot.fromString(appMulti)],
    [panelFile, ts.ScriptSnapshot.fromString(panelSrc)],
    [pageFile, ts.ScriptSnapshot.fromString(pageSrc)],
  ])
  const options = getDefaultCompilerOptions()
  options.__setupedGlobalTypes = true
  const plugin = createMpxLanguagePlugin(
    ts,
    { configFilePath: path.join(dir, 'tsconfig.json') },
    options,
    (name: string) => name,
  )
  const language = createLanguage([plugin], new Map(), id => {
    const snap = files.get(id)
    if (snap) language.scripts.set(id, snap)
  })
  const titleOffset = pageSrc.indexOf('title')
  const hasTitleHover = (
    script: NonNullable<ReturnType<typeof language.scripts.get>>,
  ) => {
    const embedded = script.generated!.embeddedCodes.get('script_ts')!
    const map = language.maps.get(embedded, script)
    return {
      embedded,
      hoverEnabled: [...map.toGeneratedLocation(titleOffset)].some(([, m]) =>
        isHoverEnabled(m.data),
      ),
    }
  }

  try {
    const page1 = language.scripts.get(pageFile)!
    const first = hasTitleHover(page1)
    expect(first.hoverEnabled).toBe(false)

    // Switch app.mpx to a single registration pointing to the same panel.mpx
    // without editing page.mpx; generated TS text stays identical, but
    // prop hover metadata changes and Volar's SourceMap must refresh.
    const singleSnap = ts.ScriptSnapshot.fromString(appSingle)
    files.set(appFile, singleSnap)
    language.scripts.set(appFile, singleSnap)
    page1.isAssociationDirty = true

    const page2 = language.scripts.get(pageFile)!
    const second = hasTitleHover(page2)
    expect(
      second.embedded.snapshot.getText(0, second.embedded.snapshot.getLength()),
    ).toBe(
      first.embedded.snapshot.getText(0, first.embedded.snapshot.getLength()),
    )
    expect(second.embedded.snapshot).not.toBe(first.embedded.snapshot)
    expect(second.hoverEnabled).toBe(true)

    // Switching back from single -> multi must also refresh Volar's SourceMap.
    const multiSnap2 = ts.ScriptSnapshot.fromString(appMulti)
    files.set(appFile, multiSnap2)
    language.scripts.set(appFile, multiSnap2)
    page2.isAssociationDirty = true

    const page3 = language.scripts.get(pageFile)!
    const third = hasTitleHover(page3)
    expect(third.embedded.snapshot).not.toBe(second.embedded.snapshot)
    expect(third.hoverEnabled).toBe(false)
  } finally {
    plugin.dispose()
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

it('keeps closed files dehydrated on service-script reads, preserves snapshot identity on hydration, and evicts via LRU', async () => {
  const openFiles = new Set<string>()
  const options = getDefaultCompilerOptions()
  options.__setupedGlobalTypes = true
  const plugin = createMpxLanguagePlugin(
    ts,
    {},
    options,
    (fileName: string) => fileName,
    undefined,
    true,
    {
      serviceScriptOnly: true,
      isFileOpen: fileName => openFiles.has(fileName),
      maxHydratedClosedFiles: 1,
    },
  )
  const language = createLanguage([plugin], new Map(), () => {})
  try {
    const srcA =
      '<template><view>{{ msgA }}</view></template><script setup lang="ts">const msgA = "a"</script>'
    const snapA = ts.ScriptSnapshot.fromString(srcA)
    const snapB = ts.ScriptSnapshot.fromString(
      '<template><view>{{ msgB }}</view></template><script setup lang="ts">const msgB = "b"</script>',
    )
    const snapC = ts.ScriptSnapshot.fromString(
      '<template><view>{{ msgC }}</view></template><script setup lang="ts">const msgC = "c"</script>',
    )
    const scriptA = language.scripts.set('/a.mpx', snapA, 'mpx')!
    const scriptB = language.scripts.set('/b.mpx', snapB, 'mpx')!
    const scriptC = language.scripts.set('/c.mpx', snapC, 'mpx')!
    const rootA = scriptA.generated!.root as MpxVirtualCode
    const rootB = scriptB.generated!.root as MpxVirtualCode
    const rootC = scriptC.generated!.root as MpxVirtualCode

    const serviceA = plugin.typescript!.getServiceScript(rootA)!
    const serviceB = plugin.typescript!.getServiceScript(rootB)!
    const serviceC = plugin.typescript!.getServiceScript(rootC)!
    expect(rootA.isHydrated).toBe(false)
    expect(rootB.isHydrated).toBe(false)
    expect(rootC.isHydrated).toBe(false)

    const hydrateInitialA = () => {
      const initialSnapshotA = serviceA.code.snapshot
      expect(
        initialSnapshotA.getText(0, initialSnapshotA.getLength()),
      ).toContain('msgA')

      const mapA = language.maps.get(serviceA.code, scriptA)
      expect(rootA.isHydrated).toBe(true)
      expect(serviceA.code.snapshot).toBe(initialSnapshotA)
      expect(
        [...mapA.toGeneratedLocation(srcA.indexOf('msgA'))].length,
      ).toBeGreaterThan(0)
      return new WeakRef(mapA)
    }
    const mapARef = hydrateInitialA()

    plugin.trimHydratedVirtualCodes()
    expect(rootA.isHydrated).toBe(true)

    language.maps.get(serviceB.code, scriptB)
    plugin.trimHydratedVirtualCodes()
    expect(rootA.isHydrated).toBe(false)
    expect(rootB.isHydrated).toBe(true)
    await new Promise(resolve => setTimeout(resolve, 10))
    queryObjects(MpxVirtualCode, { format: 'count' })
    expect(mapARef.deref()).toBeUndefined()

    openFiles.add('/a.mpx')
    const rebuiltMapA = language.maps.get(serviceA.code, scriptA)
    expect(rootA.isHydrated).toBe(true)
    expect(
      [...rebuiltMapA.toGeneratedLocation(srcA.indexOf('msgA'))].length,
    ).toBeGreaterThan(0)
    language.maps.get(serviceC.code, scriptC)
    plugin.trimHydratedVirtualCodes()
    expect(rootA.isHydrated).toBe(true)
    expect(rootB.isHydrated).toBe(false)
    expect(rootC.isHydrated).toBe(true)

    openFiles.delete('/a.mpx')
    plugin.trimHydratedVirtualCodes()
    expect(rootC.isHydrated).toBe(false)
    expect(rootA.isHydrated).toBe(true)

    void serviceB.code.mappings
    plugin.trimHydratedVirtualCodes()
    expect(rootA.isHydrated).toBe(false)
    expect(rootC.isHydrated).toBe(false)
    expect(rootB.isHydrated).toBe(true)
  } finally {
    plugin.dispose()
  }
})

it('refreshes Volar SourceMap when app.mpx registration toggles on a dehydrated consumer page', () => {
  const dir = fs.mkdtempSync(
    path.join(os.tmpdir(), 'mpx-app-dehydrated-refresh-'),
  )
  const appFile = path.join(dir, 'app.mpx')
  const panelFile = path.join(dir, 'panel.mpx')
  const pageFile = path.join(dir, 'pages/index.mpx')
  const otherPageFile = path.join(dir, 'pages/other.mpx')
  fs.mkdirSync(path.join(dir, 'pages'), { recursive: true })

  const appMulti = `<script name="json">
module.exports = {
  usingComponents: __mpx_mode__ === 'wx'
    ? { 'app-panel': './panel.mpx?env=a' }
    : { 'app-panel': './panel.mpx?env=b' }
}
</script>`
  const appSingle = `<script name="json">
module.exports = {
  usingComponents: {
    'app-panel': './panel.mpx'
  }
}
</script>`
  const panelSrc =
    '<template><view /></template><script setup lang="ts">defineProps<{ title: string }>()</script>'
  const pageSrc =
    '<template><app-panel title="hi" /></template><script setup lang="ts"></script><script type="application/json">{}</script>'
  const otherPageSrc = '<template><view /></template>'

  fs.writeFileSync(appFile, appMulti)
  fs.writeFileSync(panelFile, panelSrc)
  fs.writeFileSync(pageFile, pageSrc)
  fs.writeFileSync(otherPageFile, otherPageSrc)

  const files = new Map<string, ts.IScriptSnapshot>([
    [appFile, ts.ScriptSnapshot.fromString(appMulti)],
    [panelFile, ts.ScriptSnapshot.fromString(panelSrc)],
    [pageFile, ts.ScriptSnapshot.fromString(pageSrc)],
    [otherPageFile, ts.ScriptSnapshot.fromString(otherPageSrc)],
  ])
  const options = getDefaultCompilerOptions()
  options.__setupedGlobalTypes = true
  const plugin = createMpxLanguagePlugin(
    ts,
    { configFilePath: path.join(dir, 'tsconfig.json') },
    options,
    (name: string) => name,
    undefined,
    true,
    {
      serviceScriptOnly: true,
      isFileOpen: () => false,
      maxHydratedClosedFiles: 1,
    },
  )
  const language = createLanguage([plugin], new Map(), id => {
    const snap = files.get(id)
    if (snap) language.scripts.set(id, snap)
  })
  const titleOffset = pageSrc.indexOf('title')
  const hasTitleHover = (
    script: NonNullable<ReturnType<typeof language.scripts.get>>,
  ) => {
    const embedded = script.generated!.embeddedCodes.get('script_ts')!
    const map = language.maps.get(embedded, script)
    return {
      embedded,
      hoverEnabled: [...map.toGeneratedLocation(titleOffset)].some(([, m]) =>
        isHoverEnabled(m.data),
      ),
    }
  }

  try {
    const page1 = language.scripts.get(pageFile)!
    const root = page1.generated!.root as MpxVirtualCode
    plugin.typescript!.getServiceScript(root)
    expect(root.isHydrated).toBe(false)

    const singleSnap = ts.ScriptSnapshot.fromString(appSingle)
    files.set(appFile, singleSnap)
    language.scripts.set(appFile, singleSnap)
    page1.isAssociationDirty = true

    const page2 = language.scripts.get(pageFile)!
    expect((page2.generated!.root as MpxVirtualCode).isHydrated).toBe(false)
    const second = hasTitleHover(page2)
    expect((page2.generated!.root as MpxVirtualCode).isHydrated).toBe(true)
    expect(second.hoverEnabled).toBe(true)

    // Evict the hydrated page through capacity 1 before toggling app.mpx again.
    const otherPage = language.scripts.get(otherPageFile)!
    const otherEmbedded = otherPage.generated!.embeddedCodes.get('script_ts')!
    language.maps.get(otherEmbedded, otherPage)
    plugin.trimHydratedVirtualCodes()
    expect((page2.generated!.root as MpxVirtualCode).isHydrated).toBe(false)

    const multiSnap2 = ts.ScriptSnapshot.fromString(appMulti)
    files.set(appFile, multiSnap2)
    language.scripts.set(appFile, multiSnap2)
    page2.isAssociationDirty = true

    const page3 = language.scripts.get(pageFile)!
    const third = hasTitleHover(page3)
    expect(third.hoverEnabled).toBe(false)
  } finally {
    plugin.dispose()
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

it('retains setApplication assignment in lazy mode when resolveApplication is omitted', () => {
  const options = getDefaultCompilerOptions()
  options.__setupedGlobalTypes = true
  const plugins = createPlugins({
    modules: { '@vue/compiler-dom': CompilerDOM, typescript: ts },
    compilerOptions: {},
    mpxCompilerOptions: options,
    serviceScriptOnly: true,
  })
  const appCode = new MpxVirtualCode(
    '/app.mpx',
    'mpx',
    ts.ScriptSnapshot.fromString(
      '<script type="application/json">{"usingComponents":{"app-panel":"./panel.mpx"}}</script>',
    ),
    options,
    plugins,
    ts,
  )
  const pageCode = new MpxVirtualCode(
    '/page.mpx',
    'mpx',
    ts.ScriptSnapshot.fromString(
      '<template><app-panel /></template><script setup lang="ts"></script><script type="application/json">{}</script>',
    ),
    options,
    plugins,
    ts,
    { lazyServiceScript: true },
  )
  try {
    pageCode.setApplication({
      fileName: '/app.mpx',
      json: appCode.sfc.json!,
    })
    const shell = pageCode.embeddedCodes[0]!
    expect(shell.snapshot.getText(0, shell.snapshot.getLength())).toContain(
      '/panel.mpx',
    )
    expect(pageCode.isHydrated).toBe(false)

    void shell.mappings
    expect(pageCode.isHydrated).toBe(true)
    pageCode.dehydrate()
    expect(pageCode.isHydrated).toBe(false)

    void shell.mappings
    expect(pageCode.isHydrated).toBe(true)
    expect(pageCode.sfc.application?.fileName).toBe('/app.mpx')
    expect(shell.snapshot.getText(0, shell.snapshot.getLength())).toContain(
      '/panel.mpx',
    )
  } finally {
    appCode.dispose()
    pageCode.dispose()
  }
})

it('checks exact target before appending extensions and matches leading-wildcard tsconfig paths on absolute requests', () => {
  const dir = fs
    .realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'mpx-resolve-exact-')))
    .replace(/\\/g, '/')
  const exactFile = path.posix.join(dir, 'exact')
  const exactMpxFile = path.posix.join(dir, 'exact.mpx')
  const compMpxFile = path.posix.join(dir, 'comp.mpx')
  const overrideBtnFile = path.posix.join(dir, 'overrides/Btn.mpx')
  const importerFile = path.posix.join(dir, 'page.mpx')
  fs.mkdirSync(path.posix.join(dir, 'overrides'), { recursive: true })
  fs.writeFileSync(exactFile, '// exact file')
  fs.writeFileSync(exactMpxFile, '<template />')
  fs.writeFileSync(compMpxFile, '<template />')
  fs.writeFileSync(overrideBtnFile, '<template />')
  fs.writeFileSync(importerFile, '<template />')

  const resolver = createUsingComponentsPathResolver({
    configFilePath: path.posix.join(dir, 'tsconfig.json'),
    baseUrl: dir,
    paths: {
      '*.mpx': ['./overrides/Btn.mpx'],
    },
  })
  try {
    expect(resolver(exactFile, importerFile)?.result).toBe(exactFile)
    expect(resolver(path.posix.join(dir, 'comp'), importerFile)?.result).toBe(
      compMpxFile,
    )
    expect(resolver('./Btn.mpx', importerFile)?.result).toBe(overrideBtnFile)
  } finally {
    resolver.dispose()
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
