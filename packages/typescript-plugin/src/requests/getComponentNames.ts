import type * as ts from 'typescript'
import type { RequestContext } from './types'
import { MpxVirtualCode } from '@mpxjs/language-core'
import { getSelfComponentName, getVariableType } from './utils'

export function getComponentNames(
  this: RequestContext,
  fileName: string,
  missingApps?: string[],
) {
  const { typescript: ts, language, languageService, getFileId } = this
  const volarFile = language.scripts.get(getFileId(fileName))
  if (!(volarFile?.generated?.root instanceof MpxVirtualCode)) {
    return
  }
  const mpxCode = volarFile.generated.root
  const names = _getComponentNames(ts, languageService, mpxCode, true)
  if (!missingApps?.length) return names
  const app = mpxCode.sfc.application
  const appComponents = app?.json.usingComponents
  if (!app || !appComponents?.size) return names
  const caseSensitive = ts.sys?.useCaseSensitiveFileNames ?? true
  const canonical = (file: string) =>
    caseSensitive ? file : file.toLowerCase()
  const appName = canonical(app.fileName)
  if (!missingApps.some(file => canonical(file) === appName)) return names

  // The registration provider has observed an app deletion before tsserver's
  // watcher. Keep names with an independent declaration in this project.
  const scriptComponents = getVariableType(
    ts,
    languageService,
    mpxCode,
    '__MPX_scriptComponents',
  )
  const checker = languageService.getProgram()!.getTypeChecker()
  const globalSymbol = checker.resolveName(
    '__MPX_VLS_GlobalComponents',
    scriptComponents?.node,
    ts.SymbolFlags.Type,
    false,
  )
  const globalComponents =
    globalSymbol && checker.getDeclaredTypeOfSymbol(globalSymbol)
  const localComponents = mpxCode.sfc.json?.usingComponents
  return names.filter(
    name =>
      !appComponents.has(name) ||
      localComponents?.has(name) ||
      scriptComponents?.type.getProperty(name) ||
      globalComponents?.getProperty(name),
  )
}

export function _getComponentNames(
  ts: typeof import('typescript'),
  tsLs: ts.LanguageService,
  mpxCode: MpxVirtualCode,
  registeredOnly = false,
) {
  const names =
    getVariableType(
      ts,
      tsLs,
      mpxCode,
      registeredOnly ? '__VLS_registeredComponents' : '__VLS_components',
    )
      ?.type?.getProperties()
      .map(c => c.name)
      .filter(entry => !entry.includes('$') && !entry.startsWith('_')) ?? []

  if (!registeredOnly) names.push(getSelfComponentName(mpxCode.fileName))
  return names
}
