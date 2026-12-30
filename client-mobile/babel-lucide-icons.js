// Babel plugin: `import { X } from 'lucide-react-native'` becomes
// `import X from 'lucide-react-native/icons/x'`. The package's main file loads
// every icon it has (~1,700), and Metro does not drop the unused ones.
// A name that is not an icon keeps the original import.
const fs = require('fs');
const path = require('path');

const main = path.join(path.dirname(require.resolve('lucide-react-native')), '../esm/lucide-react-native.mjs');
const fileOf = new Map();
for (const [, names, file] of fs.readFileSync(main, 'utf8').matchAll(/export \{([^}]+)\} from '\.\/icons\/([^']+)\.mjs'/g)) {
  for (const [, name] of names.matchAll(/default as (\w+)/g)) fileOf.set(name, file);
}

module.exports = ({ types: t }) => ({
  visitor: {
    ImportDeclaration(node) {
      const { source, specifiers, importKind } = node.node;
      if (source.value !== 'lucide-react-native' || importKind === 'type') return;
      const isIcon = (s) => t.isImportSpecifier(s) && s.importKind !== 'type' && fileOf.has(s.imported.name);
      const icons = specifiers.filter(isIcon);
      if (icons.length === 0) return;
      const rest = specifiers.filter((s) => !isIcon(s));
      node.replaceWithMultiple([
        ...icons.map((s) => t.importDeclaration(
          [t.importDefaultSpecifier(s.local)],
          t.stringLiteral(`lucide-react-native/icons/${fileOf.get(s.imported.name)}`),
        )),
        ...(rest.length ? [t.importDeclaration(rest, source)] : []),
      ]);
    },
  },
});
