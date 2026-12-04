import type * as ts from 'typescript'
import type { RequestContext } from './requests/types'

import { createLanguageServicePlugin } from '@volar/typescript/lib/quickstart/createLanguageServicePlugin'
import * as mpx from '@mpxjs/language-core'
import { proxyLanguageServiceForMpx } from './common'
import { collectExtractProps } from './requests/collectExtractProps'
import { getComponentDirectives } from './requests/getComponentDirectives'
import { getComponentEvents } from './requests/getComponentEvents'
import { getComponentNames } from './requests/getComponentNames'
import { getComponentProps } from './requests/getComponentProps'
import { getElementAttrs } from './requests/getElementAttrs'
import { getElementNames } from './requests/getElementNames'
import { getImportPathForFile } from './requests/getImportPathForFile'
import { getPropertiesAtLocation } from './requests/getPropertiesAtLocation'
import { getCompletionAtPostion } from './requests/getCompletion'
import { createProjectGraphScope } from './utils/projectGraph'

const windowsPathReg = /\\/g
const maxPromotedFullFiles = 16
const promoteFirstArgMethods = new Set<string | symbol>([
  'getSemanticDiagnostics',
  'getSyntacticDiagnostics',
  'getSuggestionDiagnostics',
  'getQuickInfoAtPosition',
  'getCompletionsAtPosition',
  'getCompletionEntryDetails',
  'getCompletionEntrySymbol',
  'getSignatureHelpItems',
  'getDefinitionAndBoundSpan',
  'getDefinitionAtPosition',
  'getTypeDefinitionAtPosition',
  'getImplementationAtPosition',
  'getReferencesAtPosition',
  'findReferences',
  'getRenameInfo',
  'findRenameLocations',
  'getDocumentHighlights',
  'getCodeFixesAtPosition',
  'getApplicableRefactors',
  'getEditsForRefactor',
  'getEncodedSemanticClassifications',
  'getSemanticClassifications',
  'provideInlayHints',
  'getLinkedEditingRangeAtPosition',
  'prepareCallHierarchy',
  'provideCallHierarchyIncomingCalls',
  'provideCallHierarchyOutgoingCalls',
  'getFormattingEditsForDocument',
  'getFormattingEditsForRange',
  'getFormattingEditsAfterKeystroke',
  'getNavigationTree',
  'getNavigationBarItems',
  'getOutliningSpans',
])
const evictAfterCallMethods = new Set<string | symbol>([
  ...promoteFirstArgMethods,
  'getFileReferences',
  'getEditsForFileRename',
  'organizeImports',
  'getCombinedCodeFix',
])
const project2Service = new WeakMap<
  ts.server.Project,
  [
    mpx.Language,
    ts.LanguageServiceHost,
    ts.LanguageService,
    (fileName: string) => void,
  ]
>()

export = createLanguageServicePlugin((ts, info) => {
  const mpxOptions = getMpxCompilerOptions()
  const useOutlineMode = !mpxOptions.plugins.length
  const mpxExtensions = mpx.getAllExtensions(mpxOptions)
  const normalizePath = (fileName: string) =>
    fileName.replace(windowsPathReg, '/')
  const isMpxFile = (fileName: string) =>
    mpxExtensions.some(ext => fileName.endsWith(ext))
  const promotedFullFiles = new Set<string>()
  const emittedOutlineFiles = new Set<string>()
  let modeVersion = 0
  const isOutlineFile = (fileName: string) => {
    if (!useOutlineMode || !isMpxFile(fileName)) return false
    const normalized = normalizePath(fileName)
    if (promotedFullFiles.has(normalized)) return false
    if (info.project.getScriptInfo(fileName)?.isScriptOpen()) return false
    return true
  }
  const languagePlugin = mpx.createMpxLanguagePlugin<string>(
    ts,
    info.languageServiceHost.getCompilationSettings(),
    mpxOptions,
    id => id,
    undefined,
    true,
    { serviceScriptOnly: true, isOutlineFile },
  )

  // Install before Volar captures filesystem methods for module resolution.
  const withProjectGraphScope = mpxOptions.plugins.length
    ? <T>(run: () => T) => run()
    : createProjectGraphScope(info.languageServiceHost)
  addMpxCommands()

  return {
    languagePlugins: [languagePlugin],
    setup: language => {
      let timer: ReturnType<typeof setInterval> | undefined
      let snapshotDepth = 0
      const syncedAppVersions = new Map<string, string | undefined>()
      const markProjectAsDirty = () => {
        ;(
          info.project as ts.server.Project & { markAsDirty?: () => void }
        ).markAsDirty?.()
      }
      const markAssociationDirtyIfPresent = (fileName: string) => {
        if (!languagePlugin.hasVirtualCode(fileName)) return
        const source = language.scripts.get(fileName)
        if (source) source.isAssociationDirty = true
      }
      const canEvictOutlineFile = (fileName: string) =>
        useOutlineMode &&
        isOutlineFile(fileName) &&
        !languagePlugin.isTrackedApplication(fileName) &&
        !languagePlugin.isGlobalTypesOwner(fileName)
      const evictIfOutline = (fileName: string) => {
        if (
          canEvictOutlineFile(fileName) &&
          languagePlugin.hasVirtualCode(fileName)
        ) {
          language.scripts.delete(fileName)
        }
      }
      const evictAllOutlineFiles = () => {
        if (!useOutlineMode) return
        for (const fileName of languagePlugin.getVirtualCodeFileNames()) {
          evictIfOutline(fileName)
        }
      }
      const syncOpenOutlineFiles = () => {
        if (!useOutlineMode || !emittedOutlineFiles.size) return false
        let changed = false
        for (const fileName of [...emittedOutlineFiles]) {
          if (info.project.getScriptInfo(fileName)?.isScriptOpen()) {
            emittedOutlineFiles.delete(fileName)
            markAssociationDirtyIfPresent(fileName)
            modeVersion++
            changed = true
          }
        }
        if (changed) markProjectAsDirty()
        return changed
      }
      const ensureFullFile = (fileName: string) => {
        if (!useOutlineMode || !fileName || !isMpxFile(fileName)) return
        const normalized = normalizePath(fileName)
        let changed = syncOpenOutlineFiles()
        if (isOutlineFile(normalized)) {
          promotedFullFiles.delete(normalized)
          promotedFullFiles.add(normalized)
          if (promotedFullFiles.size > maxPromotedFullFiles) {
            for (const oldest of promotedFullFiles) {
              if (oldest === normalized) continue
              if (info.project.getScriptInfo(oldest)?.isScriptOpen()) continue
              promotedFullFiles.delete(oldest)
              markAssociationDirtyIfPresent(oldest)
              evictIfOutline(oldest)
              modeVersion++
              if (promotedFullFiles.size <= maxPromotedFullFiles) break
            }
          }
          emittedOutlineFiles.delete(normalized)
          markAssociationDirtyIfPresent(normalized)
          modeVersion++
          changed = true
        } else if (emittedOutlineFiles.delete(normalized)) {
          markAssociationDirtyIfPresent(normalized)
          modeVersion++
          changed = true
        }
        if (changed) {
          markProjectAsDirty()
          info.project.updateGraph()
        }
      }
      const getAppVersion = (fileName: string) => {
        const scriptInfo = info.project.getScriptInfo(fileName)
        return scriptInfo && !scriptInfo.isOrphan()
          ? scriptInfo.getLatestVersion()
          : undefined
      }
      const recordTrackedApplications = () => {
        const tracked = languagePlugin.getTrackedApplications()
        const trackedSet = new Set(tracked)
        for (const fileName of syncedAppVersions.keys()) {
          if (!trackedSet.has(fileName)) syncedAppVersions.delete(fileName)
        }
        for (const fileName of tracked) {
          if (!syncedAppVersions.has(fileName)) {
            syncedAppVersions.set(fileName, getAppVersion(fileName))
          }
        }
      }
      const syncTrackedApplications = () => {
        const tracked = languagePlugin.getTrackedApplications()
        const trackedSet = new Set(tracked)
        for (const fileName of syncedAppVersions.keys()) {
          if (!trackedSet.has(fileName)) syncedAppVersions.delete(fileName)
        }
        for (const fileName of tracked) {
          const version = getAppVersion(fileName)
          const hadEntry = syncedAppVersions.has(fileName)
          if (hadEntry && syncedAppVersions.get(fileName) === version) continue
          syncedAppVersions.set(fileName, version)
          if (version === undefined) {
            if (hadEntry) language.scripts.delete(fileName)
          } else if (hadEntry || !languagePlugin.hasVirtualCode(fileName)) {
            language.scripts.get(fileName, undefined, true)
          }
        }
      }
      const drainExternalChanges = () => {
        let changed = false
        languagePlugin.getExternalFilesVersion(undefined, fileName => {
          const source = language.scripts.get(fileName)
          if (source) source.isAssociationDirty = true
          changed = true
        })
        return changed
      }
      const updateGraph = info.project.updateGraph.bind(info.project)
      info.project.updateGraph = () =>
        withProjectGraphScope(() =>
          languagePlugin.withComponentFileStats(() => {
            syncOpenOutlineFiles()
            try {
              return updateGraph()
            } finally {
              recordTrackedApplications()
              evictAllOutlineFiles()
            }
          }),
        )
      const close = info.project.close.bind(info.project)
      info.project.close = () => {
        try {
          close()
        } finally {
          if (timer) {
            clearInterval(timer)
            timer = undefined
          }
          syncedAppVersions.clear()
          promotedFullFiles.clear()
          emittedOutlineFiles.clear()
          for (const fileName of languagePlugin.getVirtualCodeFileNames()) {
            language.scripts.delete(fileName)
          }
          languagePlugin.dispose()
          project2Service.delete(info.project)
        }
      }
      const getLanguageService = info.project.getLanguageService.bind(
        info.project,
      )
      info.project.getLanguageService = ensureSynchronized => {
        if (ensureSynchronized !== false) {
          syncOpenOutlineFiles()
          syncTrackedApplications()
        }
        // tsserver's clean-project fast path bypasses getProjectVersion. A new
        // platform file can sit outside include, so no root-file watcher fires.
        if (drainExternalChanges()) info.project.updateGraph()
        const service = getLanguageService(ensureSynchronized)
        // If updateGraph checked a consumer page before its app.mpx, the
        // resulting invalidation arrives during sync above; apply it once now.
        if (ensureSynchronized !== false && drainExternalChanges()) {
          info.project.updateGraph()
        }
        return service
      }
      if (!useOutlineMode) {
        mpx.decorateMpxLanguageServiceHost(
          info.languageServiceHost,
          languagePlugin,
          markAssociationDirtyIfPresent,
        )
      } else {
        const rawGetScriptVersion =
          info.languageServiceHost.getScriptVersion.bind(
            info.languageServiceHost,
          )
        info.languageServiceHost.getScriptVersion = fileName => {
          const base = rawGetScriptVersion(fileName)
          if (!isMpxFile(fileName)) return base
          const normalized = normalizePath(fileName)
          if (isOutlineFile(normalized)) {
            if (languagePlugin.isTrackedApplication(normalized)) {
              return `${base}:outline:${languagePlugin.getExternalFilesVersion(normalized, markAssociationDirtyIfPresent)}`
            }
            // Stable even when the ephemeral outline MpxVirtualCode is evicted.
            return `${base}:outline:${languagePlugin.getGlobalTypesVersion(normalized)}`
          }
          return `${base}:full:${languagePlugin.getExternalFilesVersion(normalized, markAssociationDirtyIfPresent)}`
        }
        const rawGetProjectVersion =
          info.languageServiceHost.getProjectVersion?.bind(
            info.languageServiceHost,
          )
        if (rawGetProjectVersion) {
          info.languageServiceHost.getProjectVersion = () =>
            `${rawGetProjectVersion()}:${languagePlugin.getExternalFilesVersion(undefined, markAssociationDirtyIfPresent)}:${modeVersion}`
        }
        const volarGetScriptSnapshot =
          info.languageServiceHost.getScriptSnapshot.bind(
            info.languageServiceHost,
          )
        info.languageServiceHost.getScriptSnapshot = fileName => {
          snapshotDepth++
          try {
            const snapshot = volarGetScriptSnapshot(fileName)
            if (isMpxFile(fileName)) {
              const normalized = normalizePath(fileName)
              if (isOutlineFile(normalized)) {
                emittedOutlineFiles.add(normalized)
                if (snapshotDepth === 1) {
                  evictIfOutline(normalized)
                }
              } else {
                emittedOutlineFiles.delete(normalized)
              }
            }
            return snapshot
          } finally {
            snapshotDepth--
          }
        }
        const volarGetScriptKind = info.languageServiceHost.getScriptKind?.bind(
          info.languageServiceHost,
        )
        if (volarGetScriptKind) {
          info.languageServiceHost.getScriptKind = fileName => {
            snapshotDepth++
            try {
              const kind = volarGetScriptKind(fileName)
              if (isMpxFile(fileName)) {
                const normalized = normalizePath(fileName)
                if (isOutlineFile(normalized)) {
                  emittedOutlineFiles.add(normalized)
                  if (snapshotDepth === 1) {
                    evictIfOutline(normalized)
                  }
                } else {
                  emittedOutlineFiles.delete(normalized)
                }
              }
              return kind
            } finally {
              snapshotDepth--
            }
          }
        }
      }

      const mpxLanguageService = proxyLanguageServiceForMpx(
        ts,
        language,
        info.languageService,
        mpxOptions,
        fileName => fileName,
        useOutlineMode
          ? {
              getRawSnapshot: fileName =>
                info.project.getScriptInfo(fileName)?.getSnapshot(),
              afterComponentReferenceVisit: fileName =>
                evictIfOutline(normalizePath(fileName)),
            }
          : undefined,
      )
      project2Service.set(info.project, [
        language,
        info.languageServiceHost,
        mpxLanguageService,
        ensureFullFile,
      ])

      if (useOutlineMode) {
        const proxyCache = new Map<string | symbol, (...args: any[]) => any>()
        info.languageService = new Proxy(mpxLanguageService, {
          get(target, p, receiver) {
            const value = Reflect.get(target, p, receiver)
            if (typeof value !== 'function') return value
            const promote = promoteFirstArgMethods.has(p)
            const evict = evictAfterCallMethods.has(p)
            if (!promote && !evict) return value
            let wrapped = proxyCache.get(p)
            if (!wrapped) {
              wrapped = function (this: unknown, ...args: any[]) {
                if (promote && typeof args[0] === 'string') {
                  ensureFullFile(args[0])
                }
                try {
                  return value.apply(this === receiver ? target : this, args)
                } finally {
                  if (evict) evictAllOutlineFiles()
                }
              }
              proxyCache.set(p, wrapped)
            }
            return wrapped
          },
          set(target, p, value, receiver) {
            return Reflect.set(target, p, value, receiver)
          },
        })
      } else {
        info.languageService = mpxLanguageService
      }

      timer = setInterval(() => {
        if (info.project['program']) {
          clearInterval(timer)
          timer = undefined
          info.project['program'].__mpx__ = { language }
        }
      }, 50)
    },
  }

  function getMpxCompilerOptions() {
    // tsserver already computed the project roots; this pass only reads options.
    const configHost = { ...ts.sys, readDirectory: () => [] }
    if (info.project.projectKind === ts.server.ProjectKind.Configured) {
      const tsconfig = info.project.getProjectName()
      return mpx.createParsedCommandLine(
        ts,
        configHost,
        tsconfig.replace(windowsPathReg, '/'),
      ).mpxOptions
    } else {
      return mpx.createParsedCommandLineByJson(
        ts,
        configHost,
        info.languageServiceHost.getCurrentDirectory(),
        {},
      ).mpxOptions
    }
  }

  function addMpxCommands() {
    const projectService = info.project.projectService
    projectService.logger.info(
      'Mpx: called handler processing ' + info.project.projectKind,
    )

    const session = info.session
    if (session == undefined) {
      projectService.logger.info('Mpx: there is no session in info.')
      return
    }
    if (session.addProtocolHandler == undefined) {
      // addProtocolHandler was introduced in TS 4.4 or 4.5 in 2021, see https://github.com/microsoft/TypeScript/issues/43893
      projectService.logger.info('Mpx: there is no addProtocolHandler method.')
      return
    }

    if ((session as any).handlers.has('_mpx:projectInfo')) {
      return
    }

    session.addProtocolHandler('_mpx:fileReferences', ({ arguments: args }) => {
      return (session as any).handlers.get('fileReferences')?.({
        arguments: args,
      })
    })

    session.addProtocolHandler('_mpx:projectInfo', ({ arguments: args }) => {
      return (session as any).handlers.get('projectInfo')?.({ arguments: args })
    })

    session.addProtocolHandler(
      '_mpx:collectExtractProps',
      ({ arguments: args }) => {
        return {
          response: collectExtractProps.apply(getRequestContext(args[0]), args),
        }
      },
    )
    session.addProtocolHandler(
      '_mpx:documentHighlights-full',
      ({ arguments: args }) => {
        return (session as any).handlers.get('documentHighlights-full')?.({
          arguments: args,
        })
      },
    )
    session.addProtocolHandler('_mpx:quickinfo', ({ arguments: args }) => {
      return (session as any).handlers.get('quickinfo')?.({ arguments: args })
    })
    session.addProtocolHandler(
      '_mpx:getImportPathForFile',
      ({ arguments: args }) => {
        return {
          response: getImportPathForFile.apply(
            getRequestContext(args[0]),
            args,
          ),
        }
      },
    )
    session.addProtocolHandler('_mpx:getCompletion', ({ arguments: args }) => {
      return {
        response: getCompletionAtPostion.apply(
          getRequestContext(args[0]),
          args,
        ),
      }
    })
    session.addProtocolHandler(
      '_mpx:getPropertiesAtLocation',
      ({ arguments: args }) => {
        return {
          response: getPropertiesAtLocation.apply(
            getRequestContext(args[0]),
            args,
          ),
        }
      },
    )
    session.addProtocolHandler(
      '_mpx:getComponentNames',
      ({ arguments: args }) => {
        return {
          response:
            getComponentNames.apply(getRequestContext(args[0]), args) ?? [],
        }
      },
    )
    session.addProtocolHandler(
      '_mpx:getComponentProps',
      ({ arguments: args }) => {
        return {
          response: getComponentProps.apply(getRequestContext(args[0]), args),
        }
      },
    )
    session.addProtocolHandler(
      '_mpx:getComponentEvents',
      ({ arguments: args }) => {
        return {
          response: getComponentEvents.apply(getRequestContext(args[0]), args),
        }
      },
    )
    session.addProtocolHandler(
      '_mpx:getComponentDirectives',
      ({ arguments: args }) => {
        return {
          response: getComponentDirectives.apply(
            getRequestContext(args[0]),
            args,
          ),
        }
      },
    )
    session.addProtocolHandler(
      '_mpx:getElementAttrs',
      ({ arguments: args }) => {
        return {
          response: getElementAttrs.apply(getRequestContext(args[0]), args),
        }
      },
    )
    session.addProtocolHandler(
      '_mpx:getElementNames',
      ({ arguments: args }) => {
        return {
          response: getElementNames.apply(getRequestContext(args[0]), args),
        }
      },
    )

    projectService.logger.info('Mpx specific commands are successfully added.')
  }

  function getRequestContext(fileName: string): RequestContext {
    const fileAndProject = (info.session as any).getFileAndProject({
      file: fileName,
      projectFileName: undefined,
    }) as {
      file: ts.server.NormalizedPath
      project: ts.server.Project
    }
    const existing = project2Service.get(fileAndProject.project)
    existing?.[3](fileName)
    fileAndProject.project.getLanguageService()
    const service = project2Service.get(fileAndProject.project)
    if (!service) {
      throw 'No RequestContext'
    }
    return {
      typescript: ts,
      languageService: service[2],
      languageServiceHost: service[1],
      language: service[0],
      isTsPlugin: true,
      getFileId: (fileName: string) => fileName,
    }
  }
})
