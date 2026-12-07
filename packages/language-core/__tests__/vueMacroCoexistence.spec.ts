import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import * as ts from 'typescript'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { generateGlobalTypes, getDefaultCompilerOptions } from '../src'
import {
  type TestLanguageService,
  createTestLanguageService,
} from './utils/createTestLanguageService'
import { mpxCompilerCases } from './utils/mpxCompilerCases'

const fixtureRoot = path.resolve(__dirname, 'fixtures/vue-macro-coexistence')
const requireFromTest = createRequire(__filename)
const mpxPackage = requireFromTest.resolve('@mpxjs/core/package.json')
const mpxTypes = path.join(path.dirname(mpxPackage), '@types/index.d.ts')
// Use the actual Vue 2.7 peer bundled with the test runtime, not mock signatures
// or files from the mutable inspect-extension workspace.
const vuePackage = createRequire(mpxPackage).resolve('vue/package.json')
const vueTypes = path.join(path.dirname(vuePackage), 'types/index.d.ts')

describe.each([
  ['Mpx only', []],
  ['Mpx before Vue', [mpxTypes, vueTypes]],
  ['Vue before Mpx', [vueTypes, mpxTypes]],
] as const)('setup macros: %s', (_label, additionalRootFiles) => {
  let service: TestLanguageService

  beforeAll(() => {
    service = createTestLanguageService(fixtureRoot, [
      ...additionalRootFiles,
      path.join(fixtureRoot, 'ambient-control.ts'),
    ])
  })
  afterAll(() => service.dispose())

  it.each(mpxCompilerCases.map(testCase => testCase.file))(
    'keeps valid Mpx props typed in %s',
    relativePath => {
      const fileName = service.file(relativePath)
      const diagnostics = [
        ...service.proxyLanguageService.getSyntacticDiagnostics(fileName),
        ...service.proxyLanguageService.getSemanticDiagnostics(fileName),
      ]
      expect(
        diagnostics.map(diagnostic => ({
          code: diagnostic.code,
          message: ts.flattenDiagnosticMessageText(
            diagnostic.messageText,
            '\n',
          ),
        })),
      ).toEqual([])
      const ast = service.languageService.getProgram()!.getSourceFile(fileName)!
      const declaration = ast.statements.find(
        statement =>
          ts.isTypeAliasDeclaration(statement) &&
          statement.name.text === '__VLS_PublicProps',
      )
      expect(declaration).toBeDefined()
      const checker = service.languageService.getProgram()!.getTypeChecker()
      const propertyNames = checker
        .getTypeAtLocation(declaration!)
        .getProperties()
        .map(property => property.name)
        .sort()
      const expected = mpxCompilerCases.find(
        testCase => testCase.file === relativePath,
      )!
      expect(propertyNames).toEqual(Object.keys(expected.defaults).sort())
    },
  )

  it('preserves Mpx runtime prop hover types and member completions', () => {
    const relativePath = 'runtime-props.mpx'
    const fileName = service.file(relativePath)
    const source = service.read(relativePath)
    const position = source.indexOf('props.title.toUpperCase') + 'props.'.length
    const info = service.proxyLanguageService.getQuickInfoAtPosition(
      fileName,
      position,
    )
    expect(ts.displayPartsToString(info?.displayParts)).toBe(
      '(property) title: string',
    )

    const memberPosition =
      source.indexOf('props.profile.name') + 'props.profile.'.length
    const completions = service.proxyLanguageService.getCompletionsAtPosition(
      fileName,
      memberPosition,
      {},
    )
    expect(completions?.entries.map(entry => entry.name)).toContain('name')
  })

  it('preserves typed default hover information and source definitions', () => {
    const relativePath = 'typed-defaults.mpx'
    const fileName = service.file(relativePath)
    const source = service.read(relativePath)
    const titlePosition =
      source.indexOf('props.title.toUpperCase') + 'props.'.length
    const info = service.proxyLanguageService.getQuickInfoAtPosition(
      fileName,
      titlePosition,
    )
    expect(ts.displayPartsToString(info?.displayParts)).toBe(
      '(property) title: string',
    )

    const namePosition =
      source.indexOf('props.profile.name') + 'props.profile.'.length
    const definitions = service.proxyLanguageService.getDefinitionAtPosition(
      fileName,
      namePosition,
    )
    expect(definitions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          fileName,
          textSpan: { start: source.indexOf('name: string'), length: 4 },
        }),
      ]),
    )
  })

  it.each([
    ['runtime-props.mpx', 'defineProps'],
    ['typed-defaults.mpx', 'withDefaults'],
    ['runtime-props-js.mpx', 'defineProps'],
    ['macro-aliases.mpx', 'mpxProps'],
    ['macro-aliases.mpx', 'mpxDefaults'],
  ])('preserves lexical completions in %s (%s)', (relativePath, macro) => {
    const fileName = service.file(relativePath)
    const source = service.read(relativePath)
    for (const offset of [0, Math.floor(macro.length / 2), macro.length]) {
      const position = source.indexOf(`${macro}(`) + offset
      const completions = service.proxyLanguageService.getCompletionsAtPosition(
        fileName,
        position,
        {},
      )
      expect(completions?.isMemberCompletion).toBe(false)
      const names = completions?.entries.map(entry => entry.name)
      expect(names).toEqual(
        expect.arrayContaining([
          macro,
          'defineProps',
          'defineExpose',
          'defineOptions',
          'withDefaults',
        ]),
      )
      expect(names?.filter(name => name === macro)).toHaveLength(1)
      if (relativePath === 'macro-aliases.mpx') {
        expect(names).toEqual(
          expect.arrayContaining(['mpxProps', 'mpxDefaults']),
        )
      }
      for (const name of [macro, 'defineExpose']) {
        const details = service.proxyLanguageService.getCompletionEntryDetails(
          fileName,
          position,
          name,
          {},
          undefined,
          {},
          undefined,
        )
        expect(details?.name).toBe(name)
        expect(ts.displayPartsToString(details?.displayParts)).not.toBe('')
      }
    }
  })

  it.each([
    ['typed-defaults.mpx', 'withDefaults', ['props', 'defaults']],
    ['runtime-props-js.mpx', 'defineProps', ['props']],
  ] as const)(
    'preserves Mpx signature help in %s',
    (relativePath, macro, parameters) => {
      const fileName = service.file(relativePath)
      const position =
        service.read(relativePath).indexOf(`${macro}(`) + `${macro}(`.length
      const info = service.proxyLanguageService.getSignatureHelpItems(
        fileName,
        position,
        { triggerReason: { kind: 'invoked' } },
      )
      expect(
        info?.items[0]?.parameters.map(parameter => parameter.name),
      ).toEqual(parameters)
      expect(ts.displayPartsToString(info?.items[0]?.prefixDisplayParts)).toBe(
        `${macro}(`,
      )
    },
  )

  it.each([
    'hoisted-var.mpx',
    'hoisted-var-js.mpx',
    'hoisted-destructured.mpx',
  ])(
    'preserves hoisted local function types and renames in %s',
    relativePath => {
      const fileName = service.file(relativePath)
      const source = service.read(relativePath)
      const countPosition =
        source.indexOf('props.localCount.') + 'props.'.length
      const info = service.proxyLanguageService.getQuickInfoAtPosition(
        fileName,
        countPosition,
      )
      expect(ts.displayPartsToString(info?.displayParts)).toBe(
        '(property) localCount: number',
      )
      for (const macro of ['mpxProps', 'mpxDefaults']) {
        const declaration = source.indexOf(macro)
        const call = source.indexOf(`${macro}(`)
        expect(
          service.proxyLanguageService.getDefinitionAtPosition(fileName, call),
        ).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              fileName,
              textSpan: { start: declaration, length: macro.length },
            }),
          ]),
        )
        for (const position of [declaration, call]) {
          expect(
            service.proxyLanguageService.getRenameInfo(fileName, position, {})
              .canRename,
          ).toBe(true)
          expect(
            service.proxyLanguageService.findRenameLocations(
              fileName,
              position,
              false,
              false,
            ),
          ).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                fileName,
                textSpan: { start: declaration, length: macro.length },
              }),
              expect.objectContaining({
                fileName,
                textSpan: { start: call, length: macro.length },
              }),
            ]),
          )
        }
      }
    },
  )

  it('retains errors for incorrect prop uses and defaults', () => {
    const codes = service.proxyLanguageService
      .getSemanticDiagnostics(service.file('invalid-props.mpx'))
      .map(diagnostic => diagnostic.code)
    expect(codes).toEqual([2322, 2540, 2339])
    const defaults = service.proxyLanguageService.getSemanticDiagnostics(
      service.file('invalid-defaults.mpx'),
    )
    expect(defaults.map(diagnostic => diagnostic.code)).toEqual([2322])
    const typeImport = service.proxyLanguageService.getSemanticDiagnostics(
      service.file('invalid-type-import-call.mpx'),
    )
    expect(typeImport.map(diagnostic => diagnostic.code)).toEqual([1361])
  })

  it.each([
    ['runtime-props.mpx', 'defineProps'],
    ['typed-defaults.mpx', 'withDefaults'],
    ['runtime-props-js.mpx', 'defineProps'],
  ])('preserves ambient macro navigation in %s (%s)', (relativePath, macro) => {
    const source = service.read(relativePath)
    const position = source.indexOf(`${macro}(`)
    const fileName = service.file(relativePath)
    const ambientSource = service.read('ambient-control.ts')
    const expected = service.proxyLanguageService.getDefinitionAtPosition(
      service.file('ambient-control.ts'),
      ambientSource.lastIndexOf(macro),
    )
    expect(expected?.length).toBeGreaterThan(0)
    expect(
      expected?.every(definition => definition.fileName.endsWith('.d.ts')),
    ).toBe(true)
    expect(
      service.proxyLanguageService.getDefinitionAtPosition(fileName, position),
    ).toEqual(expected)
    expect(
      service.proxyLanguageService.getDefinitionAndBoundSpan(fileName, position)
        ?.definitions,
    ).toEqual(expected)
  })

  it.each([
    ['runtime-props.mpx', 'defineProps'],
    ['typed-defaults.mpx', 'withDefaults'],
    ['runtime-props-js.mpx', 'defineProps'],
  ])('rejects incomplete macro renames in %s (%s)', (relativePath, macro) => {
    const fileName = service.file(relativePath)
    const position = service.read(relativePath).indexOf(`${macro}`)
    expect(
      service.proxyLanguageService.getRenameInfo(fileName, position, {})
        .canRename,
    ).toBe(false)
    expect(
      service.proxyLanguageService.findRenameLocations(
        fileName,
        position,
        false,
        false,
      ) ?? [],
    ).toEqual([])
  })

  it('preserves navigation and rename for explicitly imported functions', () => {
    const relativePath = 'macro-aliases.mpx'
    const fileName = service.file(relativePath)
    const source = service.read(relativePath)
    const position = source.indexOf('mpxProps(')
    const declaration = source.indexOf('mpxProps')
    const definitions = service.proxyLanguageService.getDefinitionAtPosition(
      fileName,
      position,
    )
    expect(definitions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ fileName: service.file('local-macros.ts') }),
      ]),
    )
    expect(
      service.proxyLanguageService.getRenameInfo(fileName, position, {})
        .canRename,
    ).toBe(true)
    expect(
      service.proxyLanguageService.findRenameLocations(
        fileName,
        position,
        false,
        false,
      ),
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          fileName,
          textSpan: { start: declaration, length: 'mpxProps'.length },
        }),
        expect.objectContaining({
          fileName,
          textSpan: { start: position, length: 'mpxProps'.length },
        }),
      ]),
    )
  })

  it('does not change the ambient macro in ordinary TypeScript modules', () => {
    const relativePath = 'ambient-control.ts'
    const source = service.read(relativePath)
    const position = source.indexOf('ambient.title') + 'ambient.'.length
    const info = service.proxyLanguageService.getQuickInfoAtPosition(
      service.file(relativePath),
      position,
    )
    expect(ts.displayPartsToString(info?.displayParts)).toBe(
      _label === 'Vue before Mpx'
        ? '(property) title?: string | undefined'
        : '(property) title: string',
    )
  })
})

describe('global template-helper coexistence with vue.volar 3.x', () => {
  const realMpxCoreDir = fs.realpathSync(
    path.resolve(__dirname, '../node_modules/@mpxjs/core'),
  )
  const realMiniTypesDir = fs.realpathSync(
    path.resolve(__dirname, '../node_modules/miniprogram-api-typings'),
  )

  function setupTempWorkspace(files: Record<string, string>) {
    const root = fs.realpathSync(
      fs.mkdtempSync(path.join(os.tmpdir(), 'mpx-volar-global-coexist-')),
    )
    const write = (rel: string, content: string) => {
      const target = path.join(root, rel)
      fs.mkdirSync(path.dirname(target), { recursive: true })
      fs.writeFileSync(target, content)
      return target
    }
    for (const [rel, content] of Object.entries(files)) {
      write(rel, content)
    }
    write(
      'tsconfig.json',
      JSON.stringify({
        compilerOptions: {
          target: 'ES2022',
          module: 'ESNext',
          moduleResolution: 'node',
          strict: true,
          noEmit: true,
          skipLibCheck: true,
        },
        mpxCompilerOptions: {
          strictTemplates: true,
        },
        include: ['*.mpx'],
      }),
    )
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
    return { root, write }
  }

  it('namespaces every declare global __VLS_* helper under __MPX_VLS_*', () => {
    const text = generateGlobalTypes(getDefaultCompilerOptions())
    const globalBlock = text.match(/declare global \{([\s\S]*?)\n\}/)
    expect(globalBlock).not.toBeNull()
    const bareVlsDecls = [
      ...globalBlock![1].matchAll(
        /^\s*(?:const|type|function)\s+(__VLS_[A-Za-z0-9_]+)/gm,
      ),
    ].map(match => match[1])
    expect(bareVlsDecls).toEqual([])
    expect(globalBlock![1]).toContain('__MPX_VLS_WithComponent')
  })

  it.each(['Vue helpers before Mpx', 'Mpx before Vue helpers'] as const)(
    'preserves child prop diagnostics, hover types, and definitions under conflicting %s declarations',
    order => {
      const vueVolarHelpers = `declare global {
  const __VLS_directiveBindingRestFields: { instance: null; oldValue: null; value: undefined; modifiers: any; dir: any };
  var __VLS_PROPS_FALLBACK: Record<string, unknown>;
  type __VLS_WithComponent<
    N0 extends string,
    LocalComponents,
    GlobalComponents,
    Self,
    Strict extends boolean,
    N1 extends string,
    N2 extends string = N1,
    N3 extends string = N1,
  > = N1 extends keyof LocalComponents
    ? { [K in N0]: LocalComponents[N1] }
    : Strict extends true
      ? {}
      : { [K in N0]: new (...args: any) => Record<string, any> };
  type __VLS_FunctionalComponent<T, P = {}> = (
    props: (T extends { $props: infer Props } ? Props : {}) & P,
    ctx?: any,
  ) => { __ctx?: { props?: typeof props; expose?: (exposed: T) => void } };
  type __VLS_ResolveDirectives<T, Searched extends Record<string, string[]>> = {
    [N in keyof Searched]: T[keyof T];
  };
  function __VLS_asFunctionalDirective<T, ObjectDirective>(dir: T, od: ObjectDirective): T;
  function __VLS_asFunctionalSlot<S>(slot: S): S;
  function __VLS_functionalComponentArgsRest<T extends (...args: any) => any>(t: T): any[];
  type __VLS_PrettifyGlobal<T> = { [K in keyof T]: T[K] } & {};
  type __VLS_IsFunction<T, K> = K extends keyof T ? true : false;
  type __VLS_ResolveEmits<Comp, Emits, TypeEmits = {}, NormalizedEmits = {}> = TypeEmits & NormalizedEmits;
}

export {};
`
      const childSource = `<template>
  <view>{{ label }}</view>
</template>
<script lang="ts">
import { createComponent } from '@mpxjs/core'

createComponent({
  properties: {
    label: {
      type: String,
      value: 'default',
    },
  },
  methods: {
    focusInput(id: number) {
      return id
    },
  },
})
</script>
<script type="application/json">{"component":true}</script>
`
      const parentSource = `<template>
  <child wx:ref="child" label="ok" />
  <child label="{{ 123 }}" />
</template>
<script setup lang="ts">
const { refs } = useContext()
const ok = refs.child?.focusInput(1)
const bad = refs.child?.focusInput('bad')
defineExpose({ ok, bad })
</script>
<script type="application/json">{"usingComponents":{"child":"./child.mpx"}}</script>
`
      const { root, write } = setupTempWorkspace({
        'child.mpx': childSource,
        'parent.mpx': parentSource,
      })
      const helpersFile = write('vue-volar-helpers.d.ts', vueVolarHelpers)

      let service: TestLanguageService | undefined
      try {
        const entryFirst = write(
          'entry-order.ts',
          `import './parent.mpx'\nimport './vue-volar-helpers'\n`,
        )
        const extraRoots =
          order === 'Vue helpers before Mpx' ? [helpersFile] : [entryFirst]
        service = createTestLanguageService(root, extraRoots)
        const parentFile = service.file('parent.mpx')
        const childFile = service.file('child.mpx')

        const diagnostics = [
          ...service.proxyLanguageService.getSyntacticDiagnostics(parentFile),
          ...service.proxyLanguageService.getSemanticDiagnostics(parentFile),
        ]
        const codes = diagnostics.map(d => d.code)
        expect(codes).toContain(2322)
        expect(codes).toContain(2345)

        const labelPos = parentSource.indexOf('label="{{ 123 }}"')
        const labelHover = service.proxyLanguageService.getQuickInfoAtPosition(
          parentFile,
          labelPos,
        )
        expect(ts.displayPartsToString(labelHover?.displayParts)).toBe(
          '(property) label?: string | undefined',
        )

        const tagPos =
          parentSource.indexOf('<child label="{{ 123 }}"') + '<'.length
        const tagHover = service.proxyLanguageService.getQuickInfoAtPosition(
          parentFile,
          tagPos,
        )
        expect(ts.displayPartsToString(tagHover?.displayParts)).toBe(
          '(property) child: __VLS_SelfComponent',
        )

        const focusPos = parentSource.indexOf('focusInput(1)')
        const focusHover = service.proxyLanguageService.getQuickInfoAtPosition(
          parentFile,
          focusPos,
        )
        expect(ts.displayPartsToString(focusHover?.displayParts)).toContain(
          '(method) focusInput(id: number): number',
        )

        const focusDefs = service.proxyLanguageService.getDefinitionAtPosition(
          parentFile,
          focusPos,
        )
        expect(focusDefs).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ fileName: childFile }),
          ]),
        )
        const labelDefs = service.proxyLanguageService.getDefinitionAtPosition(
          parentFile,
          labelPos,
        )
        expect(labelDefs).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ fileName: childFile }),
          ]),
        )
      } finally {
        service?.dispose()
        fs.rmSync(root, { recursive: true, force: true })
      }
    },
  )

  it('rewrites user component data fields prefixed with __MPX_VLS_ in template interpolations', () => {
    const pageSource = `<template>
  <view>{{ __MPX_VLS_status }}</view>
</template>
<script lang="ts">
import { createComponent } from '@mpxjs/core'

createComponent({
  data: {
    __MPX_VLS_status: 'ready',
  },
})
</script>
<script type="application/json">{"component":true}</script>
`
    const { root } = setupTempWorkspace({
      'page.mpx': pageSource,
    })

    let service: TestLanguageService | undefined
    try {
      service = createTestLanguageService(root)
      const pageFile = service.file('page.mpx')

      expect(service.getServiceScript('page.mpx').code).toContain(
        '__MPX_ctx.__MPX_VLS_status',
      )
      expect(
        service.proxyLanguageService.getSemanticDiagnostics(pageFile),
      ).toEqual([])

      const templateUsagePos =
        pageSource.indexOf('{{ __MPX_VLS_status }}') + '{{ '.length
      const hover = service.proxyLanguageService.getQuickInfoAtPosition(
        pageFile,
        templateUsagePos,
      )
      expect(ts.displayPartsToString(hover?.displayParts)).toContain('string')

      const scriptDeclPos = pageSource.indexOf('__MPX_VLS_status:')
      const defs = service.proxyLanguageService.getDefinitionAtPosition(
        pageFile,
        templateUsagePos,
      )
      expect(defs).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            fileName: pageFile,
            textSpan: expect.objectContaining({ start: scriptDeclPos }),
          }),
        ]),
      )
    } finally {
      service?.dispose()
      fs.rmSync(root, { recursive: true, force: true })
    }
  })
})
