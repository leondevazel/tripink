// 공유 페이지의 노선과 지도가 앱과 똑같게, 앱 코드를 브라우저용으로 바꿔 서버에 둔다.
// 아래 파일을 고치면 npm run web을 다시 돌린다
import { readFileSync, writeFileSync } from 'node:fs';
import ts from 'typescript';

import { DARK, LIGHT } from '../src/lib/theme.ts';

const FROM = new URL('../src/lib/', import.meta.url);
const TO = new URL('../../server/app/static/', import.meta.url);
const options = {
  module: ts.ModuleKind.ESNext,
  target: ts.ScriptTarget.ES2021,
  verbatimModuleSyntax: true,
  rewriteRelativeImportExtensions: true,
};

const NAMES = ['PAPER', 'INK', 'SUB', 'LINK', 'RULE', 'SOFT', 'LAND', 'LIFT'];

export const pages = ['route', 'mapStyle', 'theme'].map((name) => ({
  file: new URL(`${name}.js`, TO),
  code: ts.transpileModule(readFileSync(new URL(`${name}.ts`, FROM), 'utf8'), { compilerOptions: options }).outputText,
}));
const css = ({ DAYS, ...colors }) =>
  `:root { ${NAMES.map((name) => `--${name.toLowerCase()}: ${colors[name]};`).join(' ')} }\n` +
  DAYS.map((color, i) => `.day-${i} { --line: ${color}; }\n`).join('');
pages.push({
  file: new URL('colors.css', TO),
  code: `${css(LIGHT)}@media (prefers-color-scheme: dark) {\n${css(DARK)}}\n`,
});

if (import.meta.main) pages.forEach(({ file, code }) => writeFileSync(file, code));
