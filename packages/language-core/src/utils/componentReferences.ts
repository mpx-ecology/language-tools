import type * as ts from 'typescript'
import type { IScriptSnapshot, Language } from '@volar/language-core'
import * as CompilerDOM from '@vue/compiler-dom'
import { getAtModeBaseName } from '@mpxjs/language-shared'
import { MpxVirtualCode } from '../virtualFile/mpxFile'
import { forEachElementNode } from '../codegen/template'
import { getTemplateTagIdentities } from '../codegen/template/tagIdentity'
import { extractSpacingContentAndPosition } from '../codegen/utils/mustache'
import { createUsingComponentsPathResolver } from './formatUsingComponentsPath'

export interface ComponentReference {
  fileName: string
  textSpan: ts.TextSpan
}

interface Usage extends ComponentReference {
  targets: string[]
}

/** Project-local component identities. No workspace discovery or source-text search. */
export function createComponentReferenceIndex<T>(
  ts: typeof import('typescript'),
  language: Language<T>,
  asScriptId: (fileName: string) => T,
  afterVisitFile?: (fileName: string) => void,
) {
  let previousProgram: ts.Program | undefined
  let references = new Map<string, ComponentReference[]>()
  let usages = new Map<string, Usage[]>()
  const syntax = new WeakMap<
    IScriptSnapshot,
    ReturnType<typeof collectSyntax>
  >()
  let identities = new Map<string, string>()

  function identity(fileName: string) {
    let key = identities.get(fileName)
    if (key === undefined) {
      // The resolver supplies absolute filenames. realpath also unifies package
      // symlinks / aliases when preserveSymlinks is enabled in the TS project.
      try {
        key = ts.sys.realpath?.(fileName) ?? fileName
      } catch {
        key = fileName
      }
      key = key.replace(/\\/g, '/')
      if (!ts.sys.useCaseSensitiveFileNames) key = key.toLowerCase()
      identities.set(fileName, key)
    }
    return key
  }

  function synchronize(program: ts.Program) {
    if (program === previousProgram) return
    references = new Map()
    usages = new Map()
    identities = new Map()
    const resolve = createUsingComponentsPathResolver(
      program.getCompilerOptions(),
    )
    for (const file of program.getSourceFiles()) {
      if (!file.fileName.endsWith('.mpx')) continue
      try {
        const source = language.scripts.get(asScriptId(file.fileName))
        const root = source?.generated?.root
        if (!source || !(root instanceof MpxVirtualCode)) continue
        let collected = syntax.get(source.snapshot)
        if (!collected) {
          collected = collectSyntax(root)
          syntax.set(source.snapshot, collected)
        }
        const registrations = new Map<string, string[]>()
        const local: Usage[] = []
        for (const { name, path, textSpan } of collected.paths) {
          const target = resolve(path, file.fileName)?.result
          if (!target || target.startsWith('plugin://')) continue
          const key = identity(target)
          const targets = registrations.get(name) ?? []
          if (!targets.includes(key)) targets.push(key)
          registrations.set(name, targets)
          local.push({ fileName: file.fileName, textSpan, targets: [key] })
        }
        for (const { name, textSpan } of collected.tags) {
          const targets = registrations.get(name)
          if (targets?.length)
            local.push({ fileName: file.fileName, textSpan, targets })
        }
        usages.set(identity(file.fileName), local)
        for (const usage of local) {
          for (const target of usage.targets) {
            const entries = references.get(target) ?? []
            entries.push(usage)
            references.set(target, entries)
          }
        }
      } finally {
        afterVisitFile?.(file.fileName)
      }
    }
    for (const [target, entries] of references)
      references.set(target, dedupe(entries))
    previousProgram = program
  }

  return {
    getFileReferences(program: ts.Program, fileName: string) {
      synchronize(program)
      return references.get(identity(fileName)) ?? []
    },
    getReferencesAtPosition(
      program: ts.Program,
      fileName: string,
      offset: number,
    ) {
      const source = language.scripts.get(asScriptId(fileName))
      const root = source?.generated?.root
      if (!source || !(root instanceof MpxVirtualCode)) return
      let collected = syntax.get(source.snapshot)
      if (!collected) {
        collected = collectSyntax(root)
        syntax.set(source.snapshot, collected)
      }
      // Script symbols / template expressions keep their native TS behavior and
      // must not initialize the project index just to discover they are unrelated.
      if (
        ![...collected.paths, ...collected.tags].some(
          ({ textSpan }) =>
            offset >= textSpan.start &&
            offset <= textSpan.start + textSpan.length,
        )
      )
        return
      synchronize(program)
      const matches = usages
        .get(identity(fileName))
        ?.filter(
          ({ textSpan }) =>
            offset >= textSpan.start &&
            offset <= textSpan.start + textSpan.length,
        )
      if (!matches?.length) return
      return dedupe(
        matches.flatMap(usage =>
          usage.targets.flatMap(target => references.get(target) ?? []),
        ),
      )
    },
  }

  function dedupe(entries: ComponentReference[]) {
    const unique = new Map<string, ComponentReference>()
    for (const entry of entries) {
      const key = `${identity(entry.fileName)}:${entry.textSpan.start}:${entry.textSpan.length}`
      if (!unique.has(key)) unique.set(key, entry)
    }
    return [...unique.values()]
  }

  function collectSyntax(root: MpxVirtualCode) {
    const paths: { name: string; path: string; textSpan: ts.TextSpan }[] = []
    const tags: { name: string; textSpan: ts.TextSpan }[] = []
    const { json, template } = root.sfc
    if (json) {
      const scanner = ts.createScanner(ts.ScriptTarget.Latest, true)
      scanner.setText(json.content)
      for (const [name, candidates] of json.usingComponents ?? []) {
        for (const candidate of candidates) {
          scanner.setTextPos(candidate.offset)
          const token = scanner.scan()
          const quoted = token === ts.SyntaxKind.StringLiteral
          const start = candidate.offset + (quoted ? 1 : 0)
          const length = quoted
            ? scanner.getTokenEnd() - candidate.offset - 2
            : candidate.text.length
          paths.push({
            name,
            path: candidate.text,
            textSpan: { start: json.startTagEnd + start, length },
          })
        }
      }
    }
    if (
      template &&
      paths.some(entry => template.content.includes(entry.name)) &&
      template.ast
    ) {
      for (const node of forEachElementNode(template.ast)) {
        if (node.tag === 'component') {
          for (const prop of node.props) {
            if (
              prop.type === CompilerDOM.NodeTypes.ATTRIBUTE &&
              getAtModeBaseName(prop.name) === 'range' &&
              prop.value?.content.trim()
            ) {
              const content = prop.value.content
              const quotes =
                prop.value.loc.source.startsWith('"') ||
                prop.value.loc.source.startsWith("'")
              let offset = prop.value.loc.start.offset + (quotes ? 1 : 0)
              for (const tag of content.split(',')) {
                const extracted = extractSpacingContentAndPosition(tag)
                if (extracted?.content.trim()) {
                  tags.push({
                    name: extracted.content,
                    textSpan: {
                      start: template.startTagEnd + offset + extracted.start,
                      length: extracted.content.length,
                    },
                  })
                }
                offset += tag.length + 1
              }
            }
          }
        }
        for (const identity of getTemplateTagIdentities(node)) {
          for (const offset of [
            identity.startTagOffset,
            identity.endTagOffset,
          ]) {
            if (offset !== undefined) {
              tags.push({
                name: identity.name,
                textSpan: {
                  start: template.startTagEnd + offset,
                  length: identity.name.length,
                },
              })
            }
          }
        }
      }
    }
    return { paths, tags }
  }
}
