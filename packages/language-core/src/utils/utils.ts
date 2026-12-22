import { URI } from 'vscode-uri'

export const uriToFileName = (uri: string) =>
  URI.parse(uri).fsPath.replace(/\\/g, '/')

export function matchesTsConfigPath(request: string, patterns: string[]) {
  return patterns.some(pattern => {
    const star = pattern.indexOf('*')
    return star < 0
      ? pattern === request
      : request.length >= pattern.length - 1 &&
          request.startsWith(pattern.slice(0, star)) &&
          request.endsWith(pattern.slice(star + 1))
  })
}

export function withResolvers<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void,
    reject!: (reason?: any) => void

  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })

  return {
    promise,
    resolve,
    reject,
  }
}

export async function findResult<T, R>(
  arr: T[],
  callback: (item: T) => Promise<R>,
): Promise<R | undefined> {
  for (const item of arr) {
    try {
      const result = await callback(item)
      if (result) return result
    } catch (error) {
      return undefined
    }
  }
}

export function findResultSync<T, R>(
  arr: T[],
  callback: (item: T) => R | undefined,
): R | undefined {
  for (const item of arr) {
    const result = callback(item)
    if (result) return result
  }
}
