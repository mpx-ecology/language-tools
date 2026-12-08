import { TextDocument } from 'vscode-languageserver-textdocument'
import { expect, it } from 'vitest'
import { createJsonProject } from '../../language-server/__tests__/utils/createJsonProject'

it.each([true, false])(
  'only imports real modules in completions and fixes (JSON-only: %s)',
  async jsonOnly => {
    const p = await createJsonProject(jsonOnly, { allowJs: true })
    try {
      await p.edit(
        'sibling.mpx',
        '<script name="json">module.exports = { jsonTitleFactory() {}, siblingOnly: true }</script>',
      )
      // The IDE host loads each JSON module on its first semantic request.
      await p.service.getDiagnostics(p.uri('sibling.mpx'))
      await p.write('ignored.cjs', 'exports.jsonTitleFactory = () => "ignored"')
      p.setConfiguration('javascript', {
        preferences: { autoImportFileExcludePatterns: ['./ignored.cjs'] },
      })
      const source = `<script name="json">
const shared = require("./shared")
const title = jsonTitleFactory()
module.exports = { title, shared, hidden: siblingOnly }
</script>`
      await p.edit('index.mpx', source)
      const uri = p.uri('index.mpx')
      const doc = TextDocument.create(uri.toString(), 'mpx', 1, source)
      const at = doc.positionAt(
        source.indexOf('jsonTitleFactory') + 'jsonTitle'.length,
      )

      const { items } = await p.service.getCompletionItems(uri, at)
      const importSources = items
        .flatMap(item => {
          const entry = item.data?.original?.data?.originalItem
          return [
            entry?.source,
            entry?.data?.fileName,
            entry?.data?.moduleSpecifier,
            item.labelDetails?.description,
          ]
        })
        .filter((source): source is string => typeof source === 'string')
      expect(
        importSources.filter(source => source.includes('.__json.cjs')),
      ).toEqual([])
      const candidates = items.filter(item => item.label === 'jsonTitleFactory')
      expect(candidates).toHaveLength(1)
      const resolved = await p.service.resolveCompletionItem(candidates[0]!)
      expect(
        resolved.additionalTextEdits?.map(edit => edit.newText).join(''),
      ).toContain('factory.cjs')

      const diagnostics = (await p.service.getDiagnostics(uri))
        .filter(d => d.code === 2304)
        .sort(
          (a, b) => doc.offsetAt(a.range.start) - doc.offsetAt(b.range.start),
        )
      expect(diagnostics.map(d => doc.getText(d.range))).toEqual([
        'jsonTitleFactory',
        'siblingOnly',
      ])
      const range = {
        start: diagnostics[0].range.start,
        end: diagnostics[1].range.end,
      }
      const fixes = await p.service.getCodeActions(uri, range, {
        diagnostics,
        only: ['quickfix'],
      })
      const suggestions = JSON.stringify(
        fixes?.map(({ title, edit }) => [title, edit]),
      )
      expect(suggestions).toContain('factory.cjs')
      expect(suggestions).not.toContain('.__json.cjs')
      expect(suggestions).not.toContain('ignored.cjs')

      const actions = await p.service.getCodeActions(uri, range, {
        diagnostics,
        only: ['source.addMissingImports.ts'],
      })
      expect(actions).toHaveLength(1)
      const addAll = await p.service.resolveCodeAction(actions![0])
      expect(JSON.stringify(addAll.edit)).toContain('factory.cjs')
      expect(JSON.stringify(addAll.edit)).not.toContain('.__json.cjs')
    } finally {
      p.dispose()
    }
  },
)
