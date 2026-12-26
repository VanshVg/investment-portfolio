import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
import { expect, it } from 'vitest'

/** Every string, template and piece of JSX text under src that holds a long dash. Comments are not read. */
function longDashes(directory: string): string[] {
  return readdirSync(directory, { recursive: true, encoding: 'utf8' })
    .filter((name) => /\.tsx?$/.test(name))
    .flatMap((name) => {
      const file = ts.createSourceFile(
        name,
        readFileSync(path.join(directory, name), 'utf8'),
        ts.ScriptTarget.Latest,
        true,
      )
      const found: string[] = []
      const visit = (node: ts.Node) => {
        const text =
          ts.isStringLiteralLike(node) || ts.isJsxText(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)
            ? node.text
            : ''
        if (/[\u2013\u2014]|&[mn]dash;/.test(text)) found.push(`${name}: ${text.trim()}`)
        ts.forEachChild(node, visit)
      }
      visit(file)
      return found
    })
}

it('writes nothing on screen with an em or en dash', () => {
  expect(longDashes(path.resolve('src'))).toEqual([])
})
