import path from 'node:path'
import * as ts from 'typescript'
import { afterAll, beforeAll, expect, it } from 'vitest'
import {
  type TestLanguageService,
  createTestLanguageService,
} from './utils/createTestLanguageService'

const fixture = 'module-export.mpx'
let service: TestLanguageService
let file: string
let moduleExport: string

beforeAll(() => {
  service = createTestLanguageService(
    path.resolve(__dirname, 'fixtures/script-codegen'),
    [path.resolve(__dirname, '../node_modules/@mpxjs/core/@types/index.d.ts')],
  )
  file = service.file(fixture)
  moduleExport = service.read(fixture)
})
afterAll(() => service.dispose())

function diagnostics() {
  return [
    ...service.proxyLanguageService.getSyntacticDiagnostics(file),
    ...service.proxyLanguageService.getSemanticDiagnostics(file),
  ].map(({ code, start, length }) => ({ code, start, length }))
}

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
