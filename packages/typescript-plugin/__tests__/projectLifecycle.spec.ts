import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { queryObjects } from 'node:v8'
import * as ts from 'typescript'
import { describe, expect, it, vi } from 'vitest'
import {
  FileMap,
  MpxVirtualCode,
  createLanguage,
  createMpxLanguagePlugin,
  getDefaultCompilerOptions,
} from '@mpxjs/language-core'
import pluginFactory from '../src/index'
import {
  transformTemplateDiagnostic,
  tsServerDiagnosticSources,
} from '../src/utils/diagnostics'

const noop = () => {}
const nullLogger: ts.server.Logger = {
  close: noop,
  hasLevel: () => false,
  loggingEnabled: () => false,
  perftrc: noop,
  info: noop,
  startGroup: noop,
  endGroup: noop,
  msg: noop,
  getLogFileName: () => undefined,
}

const realMpxCoreDir = fs.realpathSync(
  path.resolve(__dirname, '../../language-core/node_modules/@mpxjs/core'),
)
const realMiniTypesDir = fs.realpathSync(
  path.resolve(
    __dirname,
    '../../language-core/node_modules/miniprogram-api-typings',
  ),
)

function createTsServerSession(
  files: Record<string, string>,
  setup?: (root: string) => void,
) {
  const root = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), 'mpx-tsserver-lifecycle-')),
  )
  const filePath = (relative: string) =>
    path.join(root, relative).replace(/\\/g, '/')
  for (const [relative, content] of Object.entries(files)) {
    const target = filePath(relative)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, content)
  }
  const nodeModules = path.join(root, 'node_modules')
  fs.mkdirSync(path.join(nodeModules, '@mpxjs'), { recursive: true })
  fs.symlinkSync(
    realMpxCoreDir,
    path.join(nodeModules, '@mpxjs', 'core'),
    'dir',
  )
  fs.symlinkSync(
    realMiniTypesDir,
    path.join(nodeModules, 'miniprogram-api-typings'),
    'dir',
  )
  setup?.(root)

  const timers = new Set<ReturnType<typeof setTimeout>>()
  const serverHost: ts.server.ServerHost = {
    ...ts.sys,
    args: [],
    newLine: '\n',
    useCaseSensitiveFileNames: ts.sys.useCaseSensitiveFileNames,
    write: noop,
    writeOutputIsTTY: () => false,
    setTimeout(callback, ms, ...args) {
      const timer = setTimeout(() => {
        timers.delete(timer)
        callback(...args)
      }, ms)
      timers.add(timer)
      return timer
    },
    clearTimeout(timer) {
      timers.delete(timer)
      clearTimeout(timer)
    },
    setImmediate,
    clearImmediate,
    watchFile: () => ({ close: noop }),
    watchDirectory: () => ({ close: noop }),
    require: (_initialPath, moduleName) =>
      moduleName === 'mpx-typescript-plugin-pack'
        ? { module: pluginFactory, error: undefined }
        : {
            module: undefined,
            error: new Error(`Unexpected plugin request: ${moduleName}`),
          },
  }
  const session = new ts.server.Session({
    host: serverHost,
    cancellationToken: ts.server.nullCancellationToken,
    useSingleInferredProject: false,
    useInferredProjectPerProjectRoot: false,
    typingsInstaller: ts.server.nullTypingsInstaller,
    byteLength: Buffer.byteLength,
    hrtime: (): [number, number] => [0, 0],
    logger: nullLogger,
    canUseEvents: false,
    globalPlugins: ['mpx-typescript-plugin-pack'],
    pluginProbeLocations: [root],
    allowLocalPluginLoads: true,
  })
  let seq = 0
  const send = <R = unknown>(command: string, args: unknown): R => {
    const res = session.executeCommand({
      seq: ++seq,
      type: 'request',
      command,
      arguments: args,
    })
    return res.response as R
  }
  const lineCol = (content: string, needle: string, offset = 1) => {
    const index = content.indexOf(needle)
    if (index < 0) throw new Error(`Missing needle: ${needle}`)
    const prefix = content.slice(0, index + offset)
    const lines = prefix.split('\n')
    return {
      line: lines.length,
      offset: lines[lines.length - 1].length + 1,
    }
  }
  const open = (relative: string) =>
    send('open', {
      file: filePath(relative),
      fileContent: fs.readFileSync(filePath(relative), 'utf8'),
      projectRootPath: root,
    })
  const close = (relative: string) =>
    send('close', {
      file: filePath(relative),
    })
  const getProject = (relative: string) =>
    (
      session as unknown as {
        projectService: ts.server.ProjectService
      }
    ).projectService.getDefaultProjectForFile(
      filePath(relative) as ts.server.NormalizedPath,
      true,
    )!
  return {
    root,
    filePath,
    send,
    lineCol,
    open,
    close,
    getProject,
    dispose() {
      const { projectService } = session as unknown as {
        projectService: ts.server.ProjectService
      }
      for (const project of [
        ...projectService.configuredProjects.values(),
        ...projectService.inferredProjects,
        ...projectService.externalProjects,
      ]) {
        project.close()
      }
      session.executeCommand({
        seq: ++seq,
        type: 'request',
        command: 'exit',
      })
      for (const timer of timers) clearTimeout(timer)
      fs.rmSync(root, { recursive: true, force: true })
    },
  }
}

function applyFileCodeEdits(
  content: string,
  edits: ts.server.protocol.FileCodeEdits[],
) {
  const lineStarts = [0]
  for (let i = 0; i < content.length; i++) {
    if (content[i] === '\n') lineStarts.push(i + 1)
  }
  const toOffset = (loc: ts.server.protocol.Location) =>
    lineStarts[loc.line - 1] + (loc.offset - 1)
  const changes = edits
    .flatMap(edit => edit.textChanges)
    .map(change => ({
      start: toOffset(change.start),
      end: toOffset(change.end),
      newText: change.newText,
    }))
    .sort((a, b) => b.start - a.start || b.end - a.end)
  let next = content
  for (const change of changes) {
    next = next.slice(0, change.start) + change.newText + next.slice(change.end)
  }
  return next
}

const baseTsconfig = JSON.stringify({
  compilerOptions: {
    target: 'ES2022',
    module: 'Node16',
    moduleResolution: 'Node16',
    strict: true,
    allowJs: true,
    checkJs: true,
    noEmit: true,
    skipLibCheck: true,
  },
  mpxCompilerOptions: {
    strictTemplates: true,
  },
  include: ['src/**/*'],
})

describe('typescript-plugin lossless semantics and project close lifecycle', () => {
  it.each([false, true])(
    'uses host file identity for related diagnostic locations without syncing (case sensitive: %s)',
    caseSensitive => {
      const hostTs = {
        ...ts,
        sys: { ...ts.sys, useCaseSensitiveFileNames: caseSensitive },
      }
      const options = getDefaultCompilerOptions()
      options.__setupedGlobalTypes = {
        absolutePath: '/node_modules/.mpx-global-types/mpx-global-types.d.ts',
      }
      const plugin = createMpxLanguagePlugin(
        hostTs,
        {},
        options,
        (name: string) => name,
        undefined,
        true,
        { serviceScriptOnly: true },
      )
      const sync = vi.fn()
      const language = createLanguage(
        [plugin],
        new FileMap(caseSensitive),
        sync,
      )
      tsServerDiagnosticSources.set(language, plugin.getVirtualCode)
      const registered = '/src/child.mpx'
      const inProgram = '/src/Child.mpx'
      const text =
        '<script setup lang="ts">\ndefineProps<{\n  count: number\n}>()\n</script>'
      try {
        const root = language.scripts.set(
          registered,
          ts.ScriptSnapshot.fromString(text),
          'mpx',
        )!.generated!.root
        const generated =
          plugin.typescript!.getServiceScript(root)!.code.snapshot
        const file = ts.createSourceFile(
          inProgram,
          generated.getText(0, generated.getLength()),
          ts.ScriptTarget.Latest,
        )
        const start = text.indexOf('count')
        expect(file.getLineAndCharacterOfPosition(start).line).toBe(0)
        sync.mockClear()
        const diagnostic: ts.Diagnostic = {
          category: ts.DiagnosticCategory.Error,
          code: 2322,
          file: undefined,
          start: undefined,
          length: undefined,
          messageText: 'Type mismatch',
          relatedInformation: [
            {
              category: ts.DiagnosticCategory.Message,
              code: 18048,
              file,
              start,
              length: 5,
              messageText: "'__MPX_ctx.count' is possibly 'undefined'.",
            },
          ],
        }
        const related = transformTemplateDiagnostic(
          hostTs,
          language,
          diagnostic,
        ).relatedInformation![0]
        expect(plugin.getVirtualCode(inProgram)).toBe(
          caseSensitive ? undefined : root,
        )
        expect(related.file!.fileName).toBe(inProgram)
        if (caseSensitive) expect(related.file).toBe(file)
        else {
          expect(
            ts.getLineAndCharacterOfPosition(related.file!, related.start!),
          ).toEqual({ line: 2, character: 2 })
          expect(
            ts.getLineAndCharacterOfPosition(
              related.file!,
              related.start! + related.length!,
            ),
          ).toEqual({ line: 2, character: 7 })
        }
        expect(sync).not.toHaveBeenCalled()
      } finally {
        plugin.dispose()
      }
    },
  )

  it('drops names supplied only by a deleted app from registration suggestions', () => {
    const appNames = ['from-app', 'local-card', 'script-card', 'typed-card']
    const registrations = Object.fromEntries(
      appNames.map(name => [name, './child.mpx']),
    )
    const env = createTsServerSession({
      'tsconfig.json': baseTsconfig,
      'src/app.mpx': `<script type="application/json">${JSON.stringify({ usingComponents: registrations })}</script>`,
      'src/child.mpx': '<script setup lang="ts">defineExpose({})</script>',
      'src/globals.d.ts': `import Child from './child.mpx'
declare module '@mpxjs/core' { interface GlobalComponents { 'typed-card': typeof Child } }`,
      'src/page.mpx': `<template><view /></template>
<script setup lang="ts">
import Child from './child.mpx'
defineOptions({ components: { 'script-card': Child } })
</script>
<script type="application/json">{"usingComponents":{"local-card":"./child.mpx"}}</script>`,
    })
    try {
      env.open('src/page.mpx')
      const page = env.filePath('src/page.mpx')
      const app = env.filePath('src/app.mpx')
      expect(env.send<string[]>('_mpx:getComponentNames', [page])).toEqual(
        expect.arrayContaining(appNames),
      )
      fs.unlinkSync(app)
      const names = env.send<string[]>('_mpx:getComponentNames', [page, [app]])
      expect(names).not.toContain('from-app')
      expect(names).toEqual(
        expect.arrayContaining(['local-card', 'script-card', 'typed-card']),
      )
    } finally {
      env.dispose()
    }
  })

  it.each(['file version', 'project changes'])(
    'evicts a deleted consumer while checking %s and keeps the project usable',
    trigger => {
      const app = '<script type="application/json">{}</script>'
      const page = '<template><view /></template>'
      const env = createTsServerSession({
        'tsconfig.json': baseTsconfig,
        'src/app.mpx': app,
        'src/temporary.mpx': page,
        'src/entry.ts': 'export const count: number = "bad"\n',
      })
      try {
        env.open('src/entry.ts')
        env.open('src/app.mpx')
        env.open('src/temporary.mpx')
        const project = env.getProject('src/entry.ts')
        const temporary = env.filePath('src/temporary.mpx')
        const appFile = env.filePath('src/app.mpx')
        expect(project.getScriptSnapshot(temporary)).toBeDefined()
        fs.unlinkSync(temporary)
        env.close('src/temporary.mpx')
        expect(project.getScriptInfo(temporary)).toBeUndefined()

        // Sync just the changed app. Its deleted consumer still has a Volar
        // virtual code when tsserver next asks for the consumer's version.
        const insertion = env.lineCol(app, '{}', 1)
        env.send('change', {
          file: appFile,
          ...insertion,
          endLine: insertion.line,
          endOffset: insertion.offset,
          insertString: '"pages":[]',
        })
        project.getScriptSnapshot(appFile)
        if (trigger === 'file version') project.getScriptVersion(temporary)
        else project.getLanguageService(false)
        expect(project.getScriptVersion(temporary)).toBe(
          project.getScriptVersion(env.filePath('src/never-created.mpx')),
        )
        project.updateGraph()
        const diagnostics = env.send<ts.server.protocol.Diagnostic[]>(
          'semanticDiagnosticsSync',
          { file: env.filePath('src/entry.ts') },
        )
        expect(diagnostics.map(diagnostic => diagnostic.code)).toContain(2322)
      } finally {
        env.dispose()
      }
    },
  )

  it.each([false, true])(
    'reports cross-file related spans at the exact Mpx prop declarations (custom plugin: %s)',
    customPlugin => {
      const child = `<script setup lang="ts">
defineProps({
  title: String,
  count: Number,
})
</script>
<script type="application/json">{"component":true}</script>`
      const page = `<template>
  <child title="{{ 123 }}" count="{{ 'bad' }}" />
</template>
<script setup lang="ts">defineExpose({})</script>
<script type="application/json">{"usingComponents":{"child":"./child.mpx"}}</script>`
      const config = JSON.parse(baseTsconfig)
      if (customPlugin) config.mpxCompilerOptions.plugins = ['./custom.cjs']
      const env = createTsServerSession({
        'tsconfig.json': JSON.stringify(config),
        'custom.cjs': 'module.exports = () => ({ name: "custom" })',
        'src/child.mpx': child,
        'src/page.mpx': page,
      })
      try {
        env.open('src/page.mpx')
        const childFile = env.filePath('src/child.mpx')
        const pageFile = env.filePath('src/page.mpx')
        const service = env.getProject('src/page.mpx').getLanguageService()
        const program = service.getProgram()!
        const generated = program.getSourceFile(childFile)!
        const generatedText = generated.text
        const generatedLines = generated.getLineStarts()
        const diagnostics = env.send<ts.server.protocol.Diagnostic[]>(
          'semanticDiagnosticsSync',
          { file: pageFile },
        )
        const spans = diagnostics
          .filter(d => d.code === 2322)
          .flatMap(d => d.relatedInformation ?? [])
          .map(info => info.span)
        expect(spans).toEqual(
          ['title: String', 'count: Number'].map(declaration => ({
            file: childFile,
            start: env.lineCol(child, declaration, 0),
            end: env.lineCol(child, declaration, declaration.length),
          })),
        )
        const errors = service
          .getSemanticDiagnostics(pageFile)
          .filter(d => d.code === 2322)
        expect(errors[0].file?.text).toBe(page)
        expect(errors[1].file).toBe(errors[0].file)
        expect(errors[0].relatedInformation?.[0].file?.text).toBe(child)
        expect(errors[1].relatedInformation?.[0].file).toBe(
          errors[0].relatedInformation?.[0].file,
        )
        expect(generated.text).toBe(generatedText)
        expect(generated.getLineStarts()).toBe(generatedLines)
      } finally {
        env.dispose()
      }
    },
  )

  it('preserves full cross-file diagnostics, ref contracts, renames, organizeImports, and transitive refs with closed .mpx files', async () => {
    await new Promise(resolve => setTimeout(resolve, 50))
    expect(queryObjects(MpxVirtualCode, { format: 'count' })).toBe(0)

    const sharedSource = `export interface Row {
  rowName: string
}\n`
    const leafSource = `<script setup lang="ts">
function reload(page: number) {
  return page + 1
}
defineExpose({ reload })
</script>
<script type="application/json">{"component":true}</script>`
    const relaySource = `<template>
  <leaf wx:ref="leaf" />
</template>
<script setup lang="ts">
const { refs } = useContext()
function getLeaf() {
  return refs.leaf
}
defineExpose({ getLeaf })
</script>
<script type="application/json">{"component":true,"usingComponents":{"leaf":"./leaf.mpx"}}</script>`
    const childSource = `<template>
  <view>{{ count }}</view>
</template>
<script setup lang="ts">
defineProps<{ count: number }>()
</script>
<script type="application/json">{"component":true}</script>`
    const closedConsumerSource = `<template>
  <view>{{ row.rowName }}</view>
  <child count="{{ 123 }}" />
</template>
<script setup lang="ts">
import type { Row } from './shared'
import Child from './child.mpx'
const unusedImport = Child
void unusedImport
defineProps<{ row: Row }>()
</script>
<script type="application/json">{"component":true,"usingComponents":{"child":"./child.mpx"}}</script>`
    const closedUnusedSource = `<template>
  <Child count="{{ 1 }}" />
</template>
<script setup lang="ts">
import Child from './child.mpx'
import { Row } from './shared'
</script>
<script type="application/json">{"component":true}</script>`
    const vendorTargetSource = `<template><view /></template>
<script setup lang="ts">defineExpose({})</script>
<script type="application/json">{"component":true}</script>`
    const vendorBridgeSource = `<template><target /></template>
<script setup lang="ts">defineExpose({})</script>
<script type="application/json">{"component":true,"usingComponents":{"target":"./target.mpx"}}</script>`
    const pageSource = `<template>
  <relay wx:ref="relay" />
  <child count="wrong" />
</template>
<script setup lang="ts">
import type { Row } from './shared'
const { refs } = useContext()
refs.relay?.getLeaf()?.reload('bad')
const row: Row = { rowName: 'ok' }
void row
</script>
<script type="application/json">
{
  "usingComponents": {
    "relay": "./relay.mpx",
    "child": "./child.mpx",
    "bridge": "../vendor/bridge.mpx"
  }
}
</script>`

    const run = () => {
      const env = createTsServerSession({
        'tsconfig.json': baseTsconfig,
        'src/shared.ts': sharedSource,
        'src/leaf.mpx': leafSource,
        'src/relay.mpx': relaySource,
        'src/child.mpx': childSource,
        'src/closed-consumer.mpx': closedConsumerSource,
        'src/closed-organize.mpx': closedUnusedSource,
        'src/page.mpx': pageSource,
        'vendor/bridge.mpx': vendorBridgeSource,
        'vendor/target.mpx': vendorTargetSource,
      })
      try {
        // Open only page.mpx; all other .mpx and shared.ts stay closed.
        env.open('src/page.mpx')

        // 1. Open page gets full prop error (TS2322) AND precise exposed ref call error (TS2345).
        const pageDiags = env.send<ts.server.protocol.Diagnostic[]>(
          'semanticDiagnosticsSync',
          { file: env.filePath('src/page.mpx') },
        )
        expect(pageDiags.some(d => d.code === 2322)).toBe(true)
        expect(pageDiags.some(d => d.code === 2345)).toBe(true)

        // 2. Rename Row.rowName from closed shared.ts includes closed-consumer.mpx template usage.
        const renameRowRes = env.send<ts.server.protocol.RenameResponseBody>(
          'rename',
          {
            file: env.filePath('src/shared.ts'),
            ...env.lineCol(sharedSource, 'rowName', 1),
          },
        )
        expect(renameRowRes.info.canRename).toBe(true)
        expect(
          renameRowRes.locs.some(
            loc => loc.file === env.filePath('src/closed-consumer.mpx'),
          ),
        ).toBe(true)

        // 3. Rename child's prop `count` includes closed-consumer.mpx template attribute usage.
        const renameCountRes = env.send<ts.server.protocol.RenameResponseBody>(
          'rename',
          {
            file: env.filePath('src/child.mpx'),
            ...env.lineCol(childSource, 'count: number', 1),
          },
        )
        expect(renameCountRes.info.canRename).toBe(true)
        expect(
          renameCountRes.locs.some(
            loc => loc.file === env.filePath('src/closed-consumer.mpx'),
          ),
        ).toBe(true)

        // 4. OrganizeImports on closed SFC keeps template-used Child import while removing unused Row import.
        const organizeEdits = env.send<ts.server.protocol.FileCodeEdits[]>(
          'organizeImports',
          {
            scope: {
              type: 'file',
              args: { file: env.filePath('src/closed-organize.mpx') },
            },
          },
        )
        const organizedText = applyFileCodeEdits(
          closedUnusedSource,
          organizeEdits,
        )
        expect(organizeEdits.length).toBeGreaterThan(0)
        expect(organizedText).toContain("import Child from './child.mpx'")
        expect(organizedText).not.toContain('Row')

        // 5. Transitive JSON references outside include (vendor/bridge.mpx -> vendor/target.mpx) are present.
        const targetRefs = env.send<{
          refs: ts.server.protocol.FileSpanWithContext[]
        }>('fileReferences', { file: env.filePath('vendor/target.mpx') })
        expect(
          targetRefs.refs.some(
            ref => ref.file === env.filePath('vendor/bridge.mpx'),
          ),
        ).toBe(true)

        // 6. Completions filter internal __MPX_VLS_* and __VLS_* helpers while keeping real entries.
        const completionRes = env.send<ts.server.protocol.CompletionInfo>(
          'completionInfo',
          {
            file: env.filePath('src/page.mpx'),
            ...env.lineCol(pageSource, 'const row: Row', 0),
          },
        )
        expect(completionRes.entries.some(entry => entry.name === 'refs')).toBe(
          true,
        )
        expect(
          completionRes.entries.some(
            entry =>
              entry.name.includes('__VLS_') ||
              entry.name.includes('__MPX_VLS_') ||
              entry.labelDetails?.description?.includes('__VLS_') ||
              entry.labelDetails?.description?.includes('__MPX_VLS_'),
          ),
        ).toBe(false)
      } finally {
        env.dispose()
      }
    }
    run()
    await new Promise(resolve => setTimeout(resolve, 50))
    expect(queryObjects(MpxVirtualCode, { format: 'count' })).toBe(0)
  })

  it('releases closed projects and session handler closures when switching projects in one ts.server.Session', async () => {
    await new Promise(resolve => setTimeout(resolve, 50))
    expect(queryObjects(MpxVirtualCode, { format: 'count' })).toBe(0)

    const entrySource = `export const ok = true\n`
    const childSource = `<script setup lang="ts">
defineProps<{ title: string }>()
</script>
<script type="application/json">{"component":true}</script>`
    const pageSource = `<template>
  <child title="hello" />
</template>
<script setup lang="ts">
defineExpose({})
</script>
<script type="application/json">{"usingComponents":{"child":"./child.mpx"}}</script>`

    const setup = () => {
      const env = createTsServerSession({
        'proj1/tsconfig.json': baseTsconfig,
        'proj1/src/entry.ts': entrySource,
        'proj1/src/child.mpx': childSource,
        'proj1/src/page.mpx': pageSource,
        'proj2/tsconfig.json': baseTsconfig,
        'proj2/src/entry.ts': entrySource,
        'proj2/src/child.mpx': childSource,
        'proj2/src/page.mpx': pageSource,
      })

      const openAndQueryProject1 = () => {
        env.open('proj1/src/entry.ts')
        env.open('proj1/src/page.mpx')
        const page1 = env.filePath('proj1/src/page.mpx')
        expect(env.send<string[]>('_mpx:getComponentNames', [page1])).toContain(
          'child',
        )
        expect(
          env.send<{ name: string }[]>('_mpx:getComponentProps', [
            page1,
            'child',
          ]),
        ).toEqual(
          expect.arrayContaining([expect.objectContaining({ name: 'title' })]),
        )
        env.send('_mpx:fileReferences', {
          file: env.filePath('proj1/src/child.mpx'),
        })
        const ref = new WeakRef(env.getProject('proj1/src/page.mpx'))
        env.close('proj1/src/entry.ts')
        env.close('proj1/src/page.mpx')
        return ref
      }
      const proj1Ref = openAndQueryProject1()

      // Opening proj2 triggers TS cleanupProjectsAndInferredProjects and closes proj1.
      env.open('proj2/src/entry.ts')
      env.open('proj2/src/page.mpx')
      const page2 = env.filePath('proj2/src/page.mpx')
      expect(env.send<string[]>('_mpx:getComponentNames', [page2])).toContain(
        'child',
      )

      return {
        proj1Ref,
        dispose: () => env.dispose(),
      }
    }

    let handle: ReturnType<typeof setup> | undefined = setup()
    try {
      await new Promise(resolve => setTimeout(resolve, 60))
      // queryObjects triggers a full V8 GC; only proj2's 2 .mpx files remain alive.
      expect(queryObjects(MpxVirtualCode, { format: 'count' })).toBe(2)
      expect(handle.proj1Ref.deref()).toBeUndefined()
    } finally {
      handle?.dispose()
      handle = undefined
    }

    await new Promise(resolve => setTimeout(resolve, 50))
    expect(queryObjects(MpxVirtualCode, { format: 'count' })).toBe(0)
  })

  it('canonicalizes symlinked external/resolved .mpx files, splits mixed batches, and frees memory on close', async () => {
    const pkgStoreComp = `.store/ui-pkg/Comp.mpx`
    const compSource = `<template>
  <view>{{ label }}</view>
</template>
<script setup lang="ts">
defineProps<{ label: string }>()
function ping(count: number) {
  return count + 1
}
defineExpose({ ping })
</script>
<script type="application/json">{"component":true}</script>`
    const helperSource = `export function formatTitle(name: string) {
  return name.toUpperCase()
}\n`
    const pageSource = `<template>
  <comp wx:ref="comp" label="{{ formatTitle('hi') }}" />
  <comp label="{{ 123 }}" />
</template>
<script setup lang="ts">
import { formatTitle } from './helper'
import Comp from 'ui-pkg/Comp.mpx'

const { refs } = useContext()
const validCall = refs.comp?.ping(1)
const invalidCall = refs.comp?.ping('bad')
void [Comp, validCall, invalidCall, formatTitle]
</script>
<script type="application/json">{"usingComponents":{"comp":"ui-pkg/Comp"}}</script>`
    const closedConsumerSource = `<template>
  <comp label="{{ 'ok' }}" />
</template>
<script setup lang="ts">
import Comp from 'ui-pkg/Comp.mpx'
void Comp
</script>
<script type="application/json">{"usingComponents":{"comp":"ui-pkg/Comp"}}</script>`

    let realCompPath = ''
    const run = () => {
      const env = createTsServerSession(
        {
          'tsconfig.json': JSON.stringify({
            compilerOptions: {
              target: 'ES2022',
              module: 'ESNext',
              moduleResolution: 'node',
              preserveSymlinks: false,
              strict: true,
              allowJs: true,
              checkJs: true,
              noEmit: true,
              skipLibCheck: true,
              baseUrl: '.',
              paths: {
                'ui-pkg/*': ['node_modules/ui-pkg/*'],
              },
            },
            mpxCompilerOptions: {
              strictTemplates: true,
            },
            include: ['src/**/*', 'node_modules/ui-pkg/**/*.mpx'],
            files: ['node_modules/ui-pkg/alias.ts'],
          }),
          '.store/ui-pkg/package.json': JSON.stringify({
            name: 'ui-pkg',
            version: '1.0.0',
          }),
          '.store/ui-pkg/alias.ts': 'export const aliasFlag = true\n',
          [pkgStoreComp]: compSource,
          'src/helper.ts': helperSource,
          'src/page.mpx': pageSource,
          'src/closed-consumer.mpx': closedConsumerSource,
        },
        root => {
          fs.symlinkSync(
            path.join(root, '.store/ui-pkg'),
            path.join(root, 'node_modules/ui-pkg'),
            'dir',
          )
        },
      )
      realCompPath = fs
        .realpathSync(env.filePath(pkgStoreComp))
        .replace(/\\/g, '/')
      try {
        env.open('src/page.mpx')

        const project = env.getProject('src/page.mpx')
        const externalFiles = project.getExternalFiles()
        expect(externalFiles).toContain(realCompPath)
        expect(externalFiles).toContain(
          env.filePath('node_modules/ui-pkg/alias.ts'),
        )
        expect(externalFiles).not.toContain(
          env.filePath('.store/ui-pkg/alias.ts'),
        )
        const program = project.getLanguageService().getProgram()!
        const compSourceFiles = program
          .getSourceFiles()
          .filter(sf => sf.fileName.endsWith('/Comp.mpx'))
        expect(compSourceFiles.map(sf => sf.fileName)).toEqual([realCompPath])

        const diags = env.send<ts.server.protocol.Diagnostic[]>(
          'semanticDiagnosticsSync',
          { file: env.filePath('src/page.mpx') },
        )
        expect(diags.some(d => d.code === 2307)).toBe(false)
        expect(diags.some(d => d.code === 2322)).toBe(true)
        expect(diags.some(d => d.code === 2345)).toBe(true)

        const def = env.send<ts.server.protocol.DefinitionInfoAndBoundSpan>(
          'definitionAndBoundSpan',
          {
            file: env.filePath('src/page.mpx'),
            ...env.lineCol(pageSource, 'ping(1)', 1),
          },
        )
        expect(def.definitions.some(d => d.file === realCompPath)).toBe(true)

        const renameRes = env.send<ts.server.protocol.RenameResponseBody>(
          'rename',
          {
            file: realCompPath,
            ...env.lineCol(compSource, 'label: string', 1),
          },
        )
        expect(renameRes.info.canRename).toBe(true)
        expect(
          renameRes.locs.some(loc => loc.file === env.filePath('src/page.mpx')),
        ).toBe(true)
        expect(
          renameRes.locs.some(
            loc => loc.file === env.filePath('src/closed-consumer.mpx'),
          ),
        ).toBe(true)
      } finally {
        env.dispose()
      }
    }

    run()
    await new Promise(resolve => setTimeout(resolve, 60))
    expect(queryObjects(MpxVirtualCode, { format: 'count' })).toBe(0)
  })
})
