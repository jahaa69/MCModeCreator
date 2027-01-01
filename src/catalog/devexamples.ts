// Exemples de l'API DEVELOPER (écrits en Java dans devapi.ts) convertis en JavaScript / Python.
// Sans Monaco : utilisable par l'éditeur de code, la documentation et les tutoriels.

export type DevLanguage = 'java' | 'javascript' | 'python';

/** Exemple converti dans le langage choisi */
export const exampleIn = (lang: DevLanguage, java: string) => (lang === 'javascript' ? toJsExample(java) : lang === 'python' ? toPyExample(java) : java);

/** Exemple de l'API (écrit en Java) converti en Python */
export function toPyExample(java: string): string {
  return java
    .replace(/\bfor \((?:Entity|Player) (\w+) : (.*)\) (.*)$/, 'for $1 in $2: $3')
    .replace(/\bif \((.*)\) ([a-zA-Z]\w*\(.*)$/, 'if $1: $2')
    .replace(/\b(?:double|int|String|boolean|Entity|Player) (\w+) = /g, '$1 = ')
    .replace(/later\((\d+), \(\) -> (.*)\);$/, 'later($1, lambda: $2)')
    .replace(/\btrue\b/g, 'True').replace(/\bfalse\b/g, 'False').replace(/ && /g, ' and ').replace(/ \|\| /g, ' or ').replace(/!(\w)/g, 'not $1')
    .replace(/;$/gm, '').replace(/;(\s)/g, '$1');
}

/** Exemple de l'API (écrit en Java) converti en JavaScript */
export function toJsExample(java: string): string {
  return java
    .replace(/\bfor \((?:Entity|Player) (\w+) : /g, 'for (const $1 of ')
    .replace(/\b(?:double|int|String|boolean|Entity|Player) (\w+) = /g, 'let $1 = ')
    .replace(/\) -> /g, ') => ');
}
