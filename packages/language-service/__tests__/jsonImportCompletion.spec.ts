import { mkdirSync } from 'node:fs'
import path from 'node:path'
import * as ts from 'typescript'
import { createLanguageService } from '@volar/language-service'
import { TextDocument } from 'vscode-languageserver-textdocument'
import { expect, it, vi } from 'vitest'
import { createTestLanguageService } from '../../language-core/__tests__/utils/createTestLanguageService'
import { createJsonProject } from '../../language-server/__tests__/utils/createJsonProject'
import { createMpxLanguageServicePlugins } from '../src'

it.each([
  ['type="application/json"', '{ "usingComponents": { "panel": "./" } }', '\n'],
  ['type="application/json"', '{ "pages": ["./"] }', '\r\n'],
  ['name="json"', "module.exports = { usingComponents: { panel: './' } }", ''],
  ['name="json"', "module.exports = { pages: ['./'] }", '\r\n'],
])('offers each tsserver path once for %s %s', async (tag, config, newline) => {
  const project = await createJsonProject(
    true,
    {},
    true,
    path.join(__dirname, 'fixtures/static-json'),
  )
  // Exercise case-sensitive path lookups even if the temp directory name is all lowercase.
  mkdirSync(path.join(project.root, 'Components'))
  await project.write('Components/panel.mpx', project.read('panel.mpx'))
  const file = 'Components/component.mpx'
  const uri = project.uri(file)
  const source = `<script ${tag}>${newline}${config}${newline}</script>`
  const offset = source.indexOf('./') + 2
  const document = TextDocument.create(uri.toString(), 'mpx', 1, source)
  await project.write(file, source)
  const tsserver = createTestLanguageService(project.root)
  const queryTsserver = vi.fn(
    async (fileName: string, position: number) =>
      tsserver.proxyLanguageService.getCompletionsAtPosition(
        fileName,
        position,
        {},
      )?.entries ?? [],
  )
  const plugins = createMpxLanguageServicePlugins(ts, {
    getCompletion: queryTsserver,
  } as unknown as Parameters<typeof createMpxLanguageServicePlugins>[1])
  const { context } = project.service
  const service = createLanguageService(
    context.language,
    plugins,
    context.env,
    context.project,
  )
  try {
    const editorPaths = (await queryTsserver(uri.fsPath, offset)).map(
      item => item.name,
    )
    expect(editorPaths.filter(name => name === 'panel.mpx')).toHaveLength(1)
    const { items } = await service.getCompletionItems(
      uri,
      document.positionAt(offset),
    )
    expect(items.filter(item => editorPaths.includes(item.label))).toEqual([])
    expect(queryTsserver).toHaveBeenCalledTimes(1)
  } finally {
    service.dispose()
    tsserver.dispose()
    project.dispose()
  }
})
