import path from 'node:path'
import * as ts from 'typescript'
import { afterAll, beforeAll, expect, it } from 'vitest'
import {
  type TestLanguageService,
  createTestLanguageService,
} from './utils/createTestLanguageService'

const fixture = 'module-export.mpx'
const control = 'default-export-control.ts'
let service: TestLanguageService
let file: string
let moduleExport: string

beforeAll(() => {
  service = createTestLanguageService(
    path.resolve(__dirname, 'fixtures/script-codegen'),
    [
      path.resolve(__dirname, '../node_modules/@mpxjs/core/@types/index.d.ts'),
      path.resolve(__dirname, 'fixtures/script-codegen', control),
    ],
  )
  file = service.file(fixture)
  moduleExport = service.read(fixture)
  service.updateFile(control, 'export {}')
})
afterAll(() => service.dispose())

function diagnostics() {
  return [
    ...service.proxyLanguageService.getSyntacticDiagnostics(file),
    ...service.proxyLanguageService.getSemanticDiagnostics(file),
  ].map(({ code, start, length }) => ({ code, start, length }))
}

function defaultComponentType() {
  const program = service.languageService.getProgram()!
  const checker = program.getTypeChecker()
  const ast = program.getSourceFile(file)!
  const symbol = checker
    .getExportsOfModule(checker.getSymbolAtLocation(ast)!)
    .find(s => s.name === 'default')!
  return checker.getTypeOfSymbolAtLocation(symbol, ast)
}

it.each(['createComponent({})', ''])(
  'exports a constructable combined component with %j',
  ctor => {
    const source = `<script lang="ts">${ctor ? "import { createComponent } from '@mpxjs/core';" : ''} export default 1; ${ctor} // normal</script>
<script setup lang="ts">defineExpose({ msg: 'ok' }) // setup</script>
<template><view>{{ msg }}</view></template>`
    service.updateFile(fixture, source)
    expect(diagnostics()).toEqual([])
    expect(
      service.languageService.getSyntacticDiagnostics(file).map(d => d.code),
    ).toEqual([])
    expect(
      service.languageService.getSemanticDiagnostics(file).map(d => d.code),
    ).not.toContain(1258)
    const instance = defaultComponentType()
      .getConstructSignatures()[0]
      ?.getReturnType()
    expect(instance?.getProperty('msg')).toBeDefined()
    const ast = service.languageService.getProgram()!.getSourceFile(file)!
    expect(
      ast.statements
        .filter(ts.isExportAssignment)
        .map(node => node.expression.getText(ast)),
    ).toEqual(['__VLS_self'])
  },
)

it('keeps a checkJs assignment error on the original default export expression', () => {
  const source = '<script>/** @type {number} */ export default "wrong"</script>'
  service.updateFile(fixture, source)
  expect(diagnostics()).toEqual([
    { code: 2322, start: source.indexOf('"wrong"'), length: 7 },
  ])
})

it.each([
  ['ts', 'export default Readonly'],
  ['ts', 'namespace Types { export type Prop = number }; export default Types'],
  ['js', '/** @typedef {{ value: number }} X */\nexport default X'],
  [
    'ts',
    'const __MPX_VLS_exportDefault = 1; export default __MPX_VLS_exportDefault',
  ],
  [
    'ts',
    'export const __MPX_VLS_exportDefault = 1; export default { value: 1 }',
  ],
  ['ts', 'const n = 1; export { n as __MPX_VLS_exportDefault, n as default }'],
  [
    'ts',
    'const __MPX_VLS_exportDefaul\\u0074 = 1; export default { __MPX_VLS_exportDefault }',
  ],
  [
    'ts',
    'export default interface Merged { value: number }; export default class Merged {}',
  ],
])('supports %s default export %s', (lang, script) => {
  service.updateFile(fixture, `<script lang="${lang}">${script}</script>`)
  expect(diagnostics()).toEqual([])
})

it('avoids names bound by setup imports and retains contextual types in regular options', () => {
  const source = `<script lang="ts">
declare function createComponent(options: { data: { count: number }; methods: { read(this: { count: number }): number } }, config?: string): void
export default { value: 1 }
createComponent({ data: { count: 1 }, methods: { read() { return this.count } } }, 'config')
</script>
<script setup lang="ts">import { ref as __MPX_VLS_exportDefault } from '@mpxjs/core';
defineExpose({ msg: __MPX_VLS_exportDefault('ok') })</script>`
  service.updateFile(fixture, source)
  expect(diagnostics()).toEqual([])
  expect(
    ts.displayPartsToString(
      service.proxyLanguageService.getQuickInfoAtPosition(
        file,
        source.indexOf('this.count') + 6,
      )?.displayParts,
    ),
  ).toContain('count: number')
  expect(defaultComponentType().getConstructSignatures()).toHaveLength(1)
})

it('keeps both diagnostics on a default reference preceding its declaration', () => {
  const source =
    '<script lang="ts">export default later; const later = 1</script>'
  service.updateFile(fixture, source)
  expect(diagnostics()).toEqual(
    [2448, 2454].map(code => ({
      code,
      start: source.indexOf('later'),
      length: 5,
    })),
  )
})

it.each([
  ['export default missing', 2304, 'missing'],
  ['let n: number; export default n; n = 1', 2454, 'n; n'],
  ['export default x; { var x = 1 }', 2454, 'x;'],
  ['export default C; class C {}', 2449, 'C;'],
] as const)(
  'keeps genuine identifier diagnostics in %s',
  (script, code, use) => {
    const source = `<script lang="ts">${script}</script>`
    service.updateFile(fixture, source)
    expect(diagnostics()).toMatchObject([{ code, start: source.indexOf(use) }])
  },
)

it('preserves duplicate default implementation diagnostics on both functions', () => {
  const source =
    '<script lang="ts">export default function f() {}; export default function f() {}</script>'
  service.updateFile(fixture, source)
  const errors = diagnostics()
  for (const start of [source.indexOf('f()'), source.lastIndexOf('f()')]) {
    expect(errors.filter(d => d.start === start).map(d => d.code)).toEqual(
      expect.arrayContaining([2323, 2393]),
    )
  }
})

it.each([
  [
    'const answer = 1; export { answer as default, answer as other }',
    'answer',
    '1',
  ],
  ['export default function make() { return 1 }', 'make', 'number'],
])('maps the default token in %s', (script, name, type) => {
  const source = `<script lang="ts">${script}</script>`
  service.updateFile(fixture, source)
  const proxy = service.proxyLanguageService
  const start = source.indexOf('default')
  for (const pos of [start, start + 3, start + 6]) {
    const hover = ts.displayPartsToString(
      proxy.getQuickInfoAtPosition(file, pos)?.displayParts,
    )
    expect(hover).toContain(type)
    expect(hover).not.toContain('__MPX_VLS_')
    if (name === 'answer') expect(hover).toContain('default')
    expect(proxy.getDefinitionAtPosition(file, pos)).toContainEqual(
      expect.objectContaining({
        fileName: file,
        textSpan: { start: source.indexOf(name), length: name.length },
      }),
    )
    if (name === 'answer')
      expect(proxy.getRenameInfo(file, pos).canRename).toBe(false)
  }
  expect(proxy.getRenameInfo(file, source.indexOf(name)).canRename).toBe(true)
  expect(
    proxy
      .findRenameLocations(file, source.indexOf(name), false, false)
      ?.map(r => r.textSpan.start)
      .sort((a, b) => a - b),
  ).toEqual([...source.matchAll(new RegExp(name, 'g'))].map(m => m.index))
  // Compare the keyword's TypeScript token spans and classifications against
  // the same source in a normal module, including an intentionally empty result.
  service.updateFile(control, script)
  const classify = (name: string, start: number) => {
    const spans = proxy.getEncodedSemanticClassifications(
      name,
      { start, length: 7 },
      ts.SemanticClassificationFormat.TwentyTwenty,
    ).spans
    return spans.map((n, i) => (i % 3 === 0 ? n - start : n))
  }
  expect(classify(file, start)).toEqual(
    classify(service.file(control), script.indexOf('default')),
  )
})

it.each(['', '<script setup lang="ts">defineExpose({})</script>'])(
  'maps an unfinished regular options script before %j',
  setup => {
    const source = `<script lang="ts">import { createComponent } from '@mpxjs/core'; createComponent({}); const a =</script>${setup}`
    service.updateFile(fixture, source)
    expect(
      service.proxyLanguageService.getSyntacticDiagnostics(file),
    ).toMatchObject([
      { code: 1109, start: source.indexOf('</script>'), length: 0 },
    ])
  },
)

it.each([
  ['function fields() { return { msg: 1 } }; defineExpose(fields())', 'number'],
  ["defineExpose<{ msg: 'typed' }>()", '"typed"'],
])('retains the template hover for %s', (setup, expected) => {
  const source = `<template><view>{{ msg }}</view></template><script setup lang="ts">${setup}</script>`
  service.updateFile(fixture, source)
  expect(diagnostics()).toEqual([])
  const hover = service.proxyLanguageService.getQuickInfoAtPosition(
    file,
    source.indexOf('msg'),
  )
  expect(ts.displayPartsToString(hover?.displayParts)).toContain(
    `msg: ${expected}`,
  )
})

it.each(['ts', 'js'])(
  'retains module export member hover and definitions in %s',
  lang => {
    const source = moduleExport.replace('lang="ts"', `lang="${lang}"`)
    service.updateFile(fixture, source)
    expect(diagnostics()).toEqual([])
    expect(service.getServiceScript(fixture).code).toContain(
      'export default __VLS_self;',
    )
    const position = source.lastIndexOf('renamed')
    const hover = service.proxyLanguageService.getQuickInfoAtPosition(
      file,
      position,
    )
    expect(ts.displayPartsToString(hover?.displayParts)).toContain(
      'renamed: number',
    )
    expect(
      service.proxyLanguageService.getDefinitionAtPosition(file, position),
    ).toContainEqual(
      expect.objectContaining({
        fileName: file,
        textSpan: {
          start: source.indexOf('renamed'),
          length: 'renamed'.length,
        },
      }),
    )
  },
)

it.each([
  'export default function () { return 1 }',
  'export default async function* () { yield 1 }',
  'export const answer = make(); export default function make() { return 1 }; export { make }',
  'export default function make(value: number): number; export default function make(value: number) { return value }',
  'export default class Model {}; export const model = new Model(); export { Model }',
  'export default abstract class {}',
  'export default interface Fields { data: number }',
  'interface Fields { data: number }; export default Fields',
  'import type { MpxComponentIns as Fields } from "@mpxjs/core"; export default Fields',
  'const x = 1; export { x as default, x as other }',
  'export { default } from "@mpxjs/core"',
  'export * as default from "@mpxjs/core"',
])('preserves the declaration or alias in %s', script => {
  service.updateFile(fixture, `<script lang="ts">${script}</script>`)
  expect(diagnostics()).toEqual([])
})

it('maps a real error in the default export expression', () => {
  const source = '<script lang="ts">export default { data: missing }</script>'
  service.updateFile(fixture, source)
  expect(diagnostics()).toEqual([
    { code: 2304, start: source.indexOf('missing'), length: 'missing'.length },
  ])
})

it('reports both default exports when the user supplies two', () => {
  const source =
    '<script lang="ts">export default 1; export default 2;</script>'
  service.updateFile(fixture, source)
  expect(diagnostics()).toMatchObject([
    { code: 2528, start: source.indexOf('export default') },
    { code: 2528, start: source.lastIndexOf('export default') },
  ])
})

it.each([
  ['ts', "{ msg: 'ok' }", '"ok"'],
  ['ts', "(({ msg: 'ok' }))", '"ok"'],
  ['js', "{ msg: 'ok' }", 'string'],
])('infers the template member from %s defineExpose(%s)', (lang, arg, type) => {
  const source = `<template><view>{{ msg }}</view></template><script setup lang="${lang}">defineExpose(${arg})</script>`
  service.updateFile(fixture, source)
  expect(diagnostics()).toEqual([])
  const hover = service.proxyLanguageService.getQuickInfoAtPosition(
    file,
    source.indexOf('msg'),
  )
  expect(ts.displayPartsToString(hover?.displayParts)).toContain(`msg: ${type}`)
})

it.each([
  '<script setup>defineExpose({ msg: "ok" })</script>',
  '<script setup>defineExpose({}) // trailing comment</script>',
  '<script>import { createComponent } from "@mpxjs/core"; createComponent({})</script>',
  '<script lang="ts">export const a = 1 // trailing comment</script>',
])('accepts an inline script ending in %s', source => {
  service.updateFile(fixture, source)
  expect(diagnostics()).toEqual([])
  expect(
    service.languageService.getSyntacticDiagnostics(file).map(d => d.code),
  ).not.toContain(1005)
})

it('retains options metadata after a trailing line comment', () => {
  const source = `<template><view>{{ count }}</view></template>
<script lang="ts">import { createComponent } from '@mpxjs/core'; createComponent({ data: { count: 1 } }) // trailing comment</script>`
  service.updateFile(fixture, source)
  expect(diagnostics()).toEqual([])
  const hover = service.proxyLanguageService.getQuickInfoAtPosition(
    file,
    source.indexOf('count'),
  )
  expect(ts.displayPartsToString(hover?.displayParts)).toContain(
    'count: number',
  )
})

it('maps an unfinished expression to the inline closing tag', () => {
  const source = '<script>const a =</script>'
  service.updateFile(fixture, source)
  expect(
    service.proxyLanguageService.getSyntacticDiagnostics(file),
  ).toMatchObject([
    { code: 1109, start: source.indexOf('</script>'), length: 0 },
  ])
})
