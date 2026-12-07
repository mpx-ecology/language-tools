import type * as ts from 'typescript'
import type { Mapping, VirtualCode } from '@volar/language-core'
import type {
  Code,
  MpxCodeInformation,
  MpxLanguagePluginReturn,
  Sfc,
  SfcBlock,
} from '../types'
import { computed, pauseTracking, resumeTracking } from 'alien-signals'
import { toString } from 'muggle-string'
import { buildMappings } from '../utils/buildMappings'
import { MpxEmbeddedCode } from './embeddedFile'

interface ResolvedEmbeddedCode {
  id: string
  parentCodeId: string | undefined
  lang: string
  linkedCodeMappings: Mapping[]
  snapshot: ts.IScriptSnapshot
  mappings: Mapping<MpxCodeInformation>[]
}

export function computedEmbeddedCodes(
  plugins: MpxLanguagePluginReturn[],
  fileName: string,
  sfc: Sfc,
  getSnapshot?: () => ts.IScriptSnapshot,
  shouldBuildMappings?: () => boolean,
) {
  const getNameToBlockMap = computed(() => {
    const blocks: Record<string, SfcBlock> = {}
    if (sfc.template) {
      blocks[sfc.template.name] = sfc.template
    }
    if (sfc.script) {
      blocks[sfc.script.name] = sfc.script
    }
    if (sfc.scriptSetup) {
      blocks[sfc.scriptSetup.name] = sfc.scriptSetup
    }
    if (sfc.json) {
      blocks[sfc.json.name] = sfc.json
    }
    for (const block of sfc.styles) {
      blocks[block.name] = block
    }
    for (const block of sfc.customBlocks) {
      blocks[block.name] = block
    }
    return blocks
  })
  const getPluginsResult = plugins.map(plugin =>
    computedPluginEmbeddedCodes(
      plugins,
      plugin,
      fileName,
      sfc,
      name => getNameToBlockMap()[name],
      getSnapshot,
      shouldBuildMappings,
    ),
  )
  const getFlatResult = computed(() => getPluginsResult.map(r => r()).flat())
  const getStructuredResult = computed(() => {
    const embeddedCodes: VirtualCode[] = []

    const remain = [...getFlatResult()]

    while (remain.length) {
      const beforeLength = remain.length
      consumeRemain()
      if (beforeLength === remain.length) {
        break
      }
    }

    for (const code of remain) {
      console.error(
        'Unable to resolve embedded: ' + code.parentCodeId + ' -> ' + code.id,
      )
    }

    return embeddedCodes

    function consumeRemain() {
      for (let i = remain.length - 1; i >= 0; i--) {
        const {
          id,
          parentCodeId,
          lang,
          linkedCodeMappings,
          snapshot,
          mappings,
        } = remain[i]
        if (!parentCodeId) {
          embeddedCodes.push({
            id,
            languageId: resolveCommonLanguageId(lang),
            linkedCodeMappings,
            snapshot,
            mappings,
            embeddedCodes: [],
          })
          remain.splice(i, 1)
        } else {
          const parent = findParentStructure(parentCodeId, embeddedCodes)
          if (parent) {
            parent.embeddedCodes ??= []
            parent.embeddedCodes.push({
              id,
              languageId: resolveCommonLanguageId(lang),
              linkedCodeMappings,
              snapshot,
              mappings,
              embeddedCodes: [],
            })
            remain.splice(i, 1)
          }
        }
      }
    }
    function findParentStructure(
      id: string,
      current: VirtualCode[],
    ): VirtualCode | undefined {
      for (const child of current) {
        if (child.id === id) {
          return child
        }
        const parent = findParentStructure(id, child.embeddedCodes ?? [])
        if (parent) {
          return parent
        }
      }
    }
  })

  return getStructuredResult
}

function computedPluginEmbeddedCodes(
  plugins: MpxLanguagePluginReturn[],
  plugin: MpxLanguagePluginReturn,
  fileName: string,
  sfc: Sfc,
  getBlockByName: (name: string) => SfcBlock | undefined,
  getSnapshot?: () => ts.IScriptSnapshot,
  shouldBuildMappings?: () => boolean,
) {
  const getUntrackedSnapshot = () => {
    if (!getSnapshot) return undefined
    pauseTracking()
    try {
      return getSnapshot()
    } finally {
      resumeTracking()
    }
  }
  const computeds = new Map<string, () => ResolvedEmbeddedCode>()
  const getComputedKey = (code: { id: string; lang: string }) =>
    code.id + '__' + code.lang
  const getCodes = computed(() => {
    try {
      if (!plugin.getEmbeddedCodes) {
        return [...computeds.values()]
      }
      const embeddedCodeInfos = plugin.getEmbeddedCodes(fileName, sfc)
      for (const oldId of computeds.keys()) {
        if (!embeddedCodeInfos.some(code => getComputedKey(code) === oldId)) {
          computeds.delete(oldId)
        }
      }
      for (const codeInfo of embeddedCodeInfos) {
        const key = getComputedKey(codeInfo)
        if (!computeds.has(key)) {
          let prevText: string | undefined
          let prevSnapshot: ts.IScriptSnapshot | undefined
          let seenSourceSnapshots: WeakSet<ts.IScriptSnapshot> | undefined
          computeds.set(
            key,
            computed(() => {
              const content: Code[] = []
              const code = new MpxEmbeddedCode(
                codeInfo.id,
                codeInfo.lang,
                content,
              )
              for (const plugin of plugins) {
                if (!plugin.resolveEmbeddedCode) {
                  continue
                }
                try {
                  plugin.resolveEmbeddedCode(fileName, sfc, code)
                } catch (e) {
                  console.error(e)
                }
              }
              const newText = toString(code.content)
              const sourceSnapshot = getUntrackedSnapshot()
              let snapshot: ts.IScriptSnapshot
              if (
                prevSnapshot &&
                prevText === newText &&
                sourceSnapshot &&
                seenSourceSnapshots &&
                !seenSourceSnapshots.has(sourceSnapshot)
              ) {
                // Only reuse across new source snapshots; external updates must
                // invalidate Volar's (embedded, source) SourceMap cache key.
                seenSourceSnapshots.add(sourceSnapshot)
                snapshot = prevSnapshot
              } else {
                prevText = newText
                prevSnapshot = createEmbeddedSnapshot(newText)
                seenSourceSnapshots = sourceSnapshot
                  ? new WeakSet([sourceSnapshot])
                  : undefined
                snapshot = prevSnapshot
              }
              if (shouldBuildMappings && !shouldBuildMappings()) {
                return {
                  id: code.id,
                  parentCodeId: code.parentCodeId,
                  lang: code.lang,
                  linkedCodeMappings: [],
                  snapshot,
                  mappings: [],
                }
              }
              const mappings = buildMappings(
                code.content.map<Code>(segment => {
                  if (typeof segment === 'string') {
                    return segment
                  }
                  const source = segment[1]
                  if (source === undefined) {
                    return segment
                  }
                  const block = getBlockByName(source)
                  if (!block) {
                    return segment
                  }
                  return [
                    segment[0],
                    undefined,
                    segment[2] + block.startTagEnd,
                    segment[3],
                  ]
                }),
              )
              const newMappings: typeof mappings = []
              const tokenMappings = new Map<symbol, Mapping>()

              for (let i = 0; i < mappings.length; i++) {
                const mapping = mappings[i]
                if (mapping.data.__combineOffset !== undefined) {
                  const offsetMapping =
                    mappings[i - mapping.data.__combineOffset]
                  if (typeof offsetMapping === 'string' || !offsetMapping) {
                    throw new Error(
                      'Invalid offset mapping, mappings: ' +
                        mappings.length +
                        ', i: ' +
                        i +
                        ', offset: ' +
                        mapping.data.__combineOffset,
                    )
                  }
                  offsetMapping.sourceOffsets.push(...mapping.sourceOffsets)
                  offsetMapping.generatedOffsets.push(
                    ...mapping.generatedOffsets,
                  )
                  offsetMapping.lengths.push(...mapping.lengths)
                  continue
                }
                if (mapping.data.__linkedToken !== undefined) {
                  const token = mapping.data.__linkedToken
                  if (tokenMappings.has(token)) {
                    const prevMapping = tokenMappings.get(token)!
                    code.linkedCodeMappings.push({
                      sourceOffsets: [prevMapping.generatedOffsets[0]],
                      generatedOffsets: [mapping.generatedOffsets[0]],
                      lengths: [Number(token.description)],
                      data: undefined,
                    })
                  } else {
                    tokenMappings.set(token, mapping)
                  }
                  continue
                }
                newMappings.push(mapping)
              }

              return {
                id: code.id,
                parentCodeId: code.parentCodeId,
                lang: code.lang,
                linkedCodeMappings: code.linkedCodeMappings,
                snapshot,
                mappings: newMappings,
              }
            }),
          )
        }
      }
    } catch (e) {
      console.error(e)
    }
    return [...computeds.values()]
  })

  return computed(() => getCodes().map(_file => _file()))
}

// Standalone factory so snapshot closures never capture Sfc or MpxVirtualCode.
export function createEmbeddedSnapshot(newText: string): ts.IScriptSnapshot {
  const changeRanges = new WeakMap<
    ts.IScriptSnapshot,
    ts.TextChangeRange | undefined
  >()
  return {
    getText: (start, end) => newText.slice(start, end),
    getLength: () => newText.length,
    getChangeRange(oldSnapshot) {
      if (!changeRanges.has(oldSnapshot)) {
        changeRanges.set(oldSnapshot, undefined)
        const oldText = oldSnapshot.getText(0, oldSnapshot.getLength())
        const changeRange = fullDiffTextChangeRange(oldText, newText)
        if (changeRange) {
          changeRanges.set(oldSnapshot, changeRange)
        }
      }
      return changeRanges.get(oldSnapshot)
    },
  }
}

function fullDiffTextChangeRange(
  oldText: string,
  newText: string,
): ts.TextChangeRange | undefined {
  for (
    let start = 0;
    start < oldText.length && start < newText.length;
    start++
  ) {
    if (oldText[start] !== newText[start]) {
      let end = oldText.length
      for (
        let i = 0;
        i < oldText.length - start && i < newText.length - start;
        i++
      ) {
        if (
          oldText[oldText.length - i - 1] !== newText[newText.length - i - 1]
        ) {
          break
        }
        end--
      }
      let length = end - start
      let newLength = length + (newText.length - oldText.length)
      if (newLength < 0) {
        length -= newLength
        newLength = 0
      }
      return {
        span: { start, length },
        newLength,
      }
    }
  }
}

export function resolveCommonLanguageId(lang: string) {
  switch (lang) {
    case 'js':
      return 'javascript'
    case 'cjs':
      return 'javascript'
    case 'mjs':
      return 'javascript'
    case 'ts':
      return 'typescript'
    case 'cts':
      return 'typescript'
    case 'mts':
      return 'typescript'
  }
  return lang
}
