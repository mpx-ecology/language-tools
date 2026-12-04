import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { queryObjects } from 'node:v8'
import * as ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { MpxVirtualCode } from '@mpxjs/language-core'
import pluginFactory from '../src/index'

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

const mpxCoreTypes = `
export interface Ref<T = any> {
  value: T
}
export interface ShallowRef<T = any> {
  value: T
}
export type UnwrapRef<T> = T extends Ref<infer V> ? V : T
export type PropType<T> = { new (...args: any[]): T } | { (): T }
export interface GlobalComponents {}
export interface GlobalDirectives {}
export interface MpxComponentIns {}
export interface ObjectDirective {
  [key: string]: any
}
export type ShortEmitsToObject<T> = T
export function unref<T>(val: T): UnwrapRef<T>
export function createComponent<T>(opt: T): T
`

function createTsServerSession(files: Record<string, string>) {
  const root = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), 'mpx-tsserver-outline-')),
  )
  const filePath = (relative: string) =>
    path.join(root, relative).replace(/\\/g, '/')
  const allFiles: Record<string, string> = {
    'node_modules/@mpxjs/core/package.json': JSON.stringify({
      name: '@mpxjs/core',
      types: 'index.d.ts',
    }),
    'node_modules/@mpxjs/core/index.d.ts': mpxCoreTypes,
    'node_modules/miniprogram-api-typings/package.json': JSON.stringify({
      name: 'miniprogram-api-typings',
      types: 'index.d.ts',
    }),
    'node_modules/miniprogram-api-typings/index.d.ts': `
declare namespace WechatMiniprogram {
  namespace Component {
    type ShortProperty = StringConstructor | NumberConstructor | BooleanConstructor
    type AllProperty = ShortProperty | { type: ShortProperty; value?: any; optionalTypes?: ShortProperty[] }
    type PropertyToData<T> = T extends StringConstructor
      ? string
      : T extends NumberConstructor
        ? number
        : T extends BooleanConstructor
          ? boolean
          : any
    interface Lifetimes {}
    interface OtherOption {}
    interface Instance<D, P, M, A> {}
  }
  namespace Page {
    interface ILifetime {}
  }
}
`,
    ...files,
  }
  for (const [relative, content] of Object.entries(allFiles)) {
    const target = filePath(relative)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, content)
  }
  const serverHost: ts.server.ServerHost = {
    ...ts.sys,
    args: [],
    newLine: '\n',
    useCaseSensitiveFileNames: ts.sys.useCaseSensitiveFileNames,
    write: noop,
    writeOutputIsTTY: () => false,
    setTimeout,
    clearTimeout,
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
      session.executeCommand({
        seq: ++seq,
        type: 'request',
        command: 'exit',
      })
      fs.rmSync(root, { recursive: true, force: true })
    },
  }
}

const tsconfig = JSON.stringify({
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

const optionsChildSource = `<template>
  <view>{{ notify().brokenTemplateProp }}</view>
</template>
<script lang="ts">
import { createComponent } from '@mpxjs/core'

createComponent({
  properties: {
    title: {
      type: String,
    },
  },
  methods: {
    notify() {
      return 'ok'
    },
  },
})
</script>
<script type="application/json">{"component":true}</script>`

const setupChildSource = `<template>
  <view>{{ count.unknownSetupProp }}</view>
</template>
<script setup lang="ts">
const props = defineProps<{
  count: number
}>()
defineOptions({
  data: { ready: true },
})
defineExpose({
  count: props.count,
})
</script>
<script type="application/json">{"component":true}</script>`

const pageSource = `<template>
  <options-child title="{{ 123 }}" />
  <setup-child count="wrong" />
</template>
<script setup lang="ts">
defineExpose({})
</script>
<script type="application/json">
{
  "usingComponents": {
    "options-child": "../components/options-child.mpx",
    "setup-child": "../components/setup-child.mpx"
  }
}
</script>`

const dynamicConsumerSource = `<template>
  <view mpxTagName="options-child" />
  <component is="{{ kind }}" range="options-child, setup-child" />
</template>
<script setup lang="ts">
const kind = 'options-child'
defineExpose({ kind })
</script>
<script type="application/json">
{
  "usingComponents": {
    "options-child": "./options-child.mpx",
    "setup-child": "./setup-child.mpx"
  }
}
</script>`

const entryTsSource = `export const ready = true\n`

describe('typescript-plugin outline mode and ephemeral virtual code eviction', () => {
  it('evicts closed outline MpxVirtualCode instances on initial TS load and frees all virtual codes on close', async () => {
    const run = () => {
      const env = createTsServerSession({
        'tsconfig.json': tsconfig,
        'src/entry.ts': entryTsSource,
        'src/components/options-child.mpx': optionsChildSource,
        'src/components/setup-child.mpx': setupChildSource,
        'src/components/consumer.mpx': dynamicConsumerSource,
        'src/pages/index.mpx': pageSource,
      })
      try {
        env.open('src/entry.ts')
        const diags = env.send<ts.server.protocol.Diagnostic[]>(
          'semanticDiagnosticsSync',
          { file: env.filePath('src/entry.ts') },
        )
        expect(diags).toEqual([])
        // All 4 closed .mpx files use outline mode and are evicted after initial graph load.
        expect(queryObjects(MpxVirtualCode, { format: 'count' })).toBe(0)
      } finally {
        env.dispose()
      }
    }
    run()
    // Let closing FSWatcher handles finish tearing down on Node's event loop.
    await new Promise(resolve => setTimeout(resolve, 50))
    expect(queryObjects(MpxVirtualCode, { format: 'count' })).toBe(0)
  })

  it('type-checks open pages against closed outline children, supports props/hover/definition, promotes on open/query, and cleans up refs & close', async () => {
    const run = () => {
      const env = createTsServerSession({
        'tsconfig.json': tsconfig,
        'src/entry.ts': entryTsSource,
        'src/components/options-child.mpx': optionsChildSource,
        'src/components/setup-child.mpx': setupChildSource,
        'src/components/consumer.mpx': dynamicConsumerSource,
        'src/pages/index.mpx': pageSource,
      })
      try {
        env.open('src/pages/index.mpx')
        const indexPath = env.filePath('src/pages/index.mpx')
        const optionsChildPath = env.filePath(
          'src/components/options-child.mpx',
        )
        const setupChildPath = env.filePath('src/components/setup-child.mpx')

        // Open page receives full prop type diagnostics against both closed outline children.
        const pageDiags = env.send<ts.server.protocol.Diagnostic[]>(
          'semanticDiagnosticsSync',
          { file: indexPath },
        )
        const ts2322Messages = pageDiags
          .filter(d => d.code === 2322)
          .map(d => d.text)
        expect(ts2322Messages).toHaveLength(2)
        expect(
          ts2322Messages.some(
            msg => msg.includes("'number'") && msg.includes("'string'"),
          ),
        ).toBe(true)
        expect(
          ts2322Messages.some(
            msg => msg.includes("'string'") && msg.includes("'number'"),
          ),
        ).toBe(true)

        // Hover & Mpx component requests on open page read closed children's full types.
        const titlePos = env.lineCol(pageSource, 'title=', 1)
        const titleHover = env.send<ts.server.protocol.QuickInfoResponseBody>(
          'quickinfo',
          { file: indexPath, ...titlePos },
        )
        expect(titleHover.displayString).toContain('string')

        const setupProps = env.send<{ name: string; type?: string }[]>(
          '_mpx:getComponentProps',
          [indexPath, 'setup-child'],
        )
        expect(setupProps.find(p => p.name === 'count')?.type).toContain(
          'number',
        )

        const componentNames = env.send<string[]>('_mpx:getComponentNames', [
          indexPath,
        ])
        expect(componentNames).toContain('options-child')
        expect(componentNames).toContain('setup-child')

        // Go-to-Definition into closed outline child lands accurately without promoting the child.
        const countPos = env.lineCol(pageSource, 'count="wrong"', 1)
        const setupDef =
          env.send<ts.server.protocol.DefinitionInfoAndBoundSpan>(
            'definitionAndBoundSpan',
            { file: indexPath, ...countPos },
          )
        const expectedSetupCountLine = setupChildSource
          .slice(0, setupChildSource.indexOf('count: number'))
          .split('\n').length
        expect(
          setupDef.definitions.some(
            d =>
              d.file === setupChildPath &&
              d.start.line === expectedSetupCountLine,
          ),
        ).toBe(true)

        const optionsDef =
          env.send<ts.server.protocol.DefinitionInfoAndBoundSpan>(
            'definitionAndBoundSpan',
            { file: indexPath, ...titlePos },
          )
        const expectedOptionsTitleLine = optionsChildSource
          .slice(0, optionsChildSource.indexOf('title: {'))
          .split('\n').length
        expect(
          optionsDef.definitions.some(
            d =>
              d.file === optionsChildPath &&
              d.start.line === expectedOptionsTitleLine,
          ),
        ).toBe(true)

        // Only the open page stays in fileRegistry after cross-file lookups.
        expect(queryObjects(MpxVirtualCode, { format: 'count' })).toBe(1)

        // Querying fileReferences finds closed consumers' JSON, mpxTagName, and <component range> tags
        // while keeping evicted outline virtual codes collected.
        const refs = env.send<{
          refs: ts.server.protocol.FileSpanWithContext[]
        }>('fileReferences', { file: optionsChildPath })
        const consumerRefs = refs.refs.filter(
          ref => ref.file === env.filePath('src/components/consumer.mpx'),
        )
        expect(consumerRefs.length).toBeGreaterThanOrEqual(3)
        expect(queryObjects(MpxVirtualCode, { format: 'count' })).toBe(1)

        // Opening a previously closed .mpx file immediately promotes it to full template diagnostics.
        env.open('src/components/options-child.mpx')
        const openedChildDiags = env.send<ts.server.protocol.Diagnostic[]>(
          'semanticDiagnosticsSync',
          { file: optionsChildPath },
        )
        expect(
          openedChildDiags.some(
            d => d.code === 2339 && d.text.includes('brokenTemplateProp'),
          ),
        ).toBe(true)

        // Querying a still-closed .mpx file directly promotes it on demand.
        const queriedClosedDiags = env.send<ts.server.protocol.Diagnostic[]>(
          'semanticDiagnosticsSync',
          { file: setupChildPath },
        )
        expect(
          queriedClosedDiags.some(
            d => d.code === 2339 && d.text.includes('unknownSetupProp'),
          ),
        ).toBe(true)
      } finally {
        env.dispose()
      }
    }
    run()
    // Let closing FSWatcher handles finish tearing down on Node's event loop.
    await new Promise(resolve => setTimeout(resolve, 50))
    expect(queryObjects(MpxVirtualCode, { format: 'count' })).toBe(0)
  })
})
