// lucide-react-native's main file loads all ~1,700 icons, 44% of the app's
// modules, at every start. babel-lucide-icons.js points each import at its own
// icon file. It is off in tests, whose mocks replace the main file.
import { transformSync } from '@babel/core';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

const root = join(__dirname, '..');
const plugin = join(root, 'babel-lucide-icons.js');
const build = (code: string) =>
  transformSync(code, { filename: 'a.tsx', configFile: false, babelrc: false, plugins: ['@babel/plugin-syntax-jsx', plugin] })!.code!;

it('imports each icon from its own file, under the name the code uses', () => {
  expect(build("import { Trash2, X as Close } from 'lucide-react-native';").split('\n')).toEqual([
    'import Trash2 from "lucide-react-native/icons/trash-2";',
    'import Close from "lucide-react-native/icons/x";',
  ]);
});

it('leaves a name it does not know, and other packages, as they are', () => {
  expect(build("import { X, LucideProvider } from 'lucide-react-native';")).toContain("import { LucideProvider } from 'lucide-react-native'");
  expect(build("import { X } from 'other';")).toBe("import { X } from 'other';");
});

it('covers every icon the app imports, so none brings the main file back', () => {
  const files = ['app', 'components', 'lib', 'store', 'widgets'].flatMap((dir) =>
    (readdirSync(join(root, dir), { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f)).map((f) => join(root, dir, f)));
  const left: string[] = [];
  let seen = 0;
  for (const file of files) {
    for (const [, names] of readFileSync(file, 'utf8').matchAll(/import \{([^}]+)\} from 'lucide-react-native'/g)) {
      const icons = names.split(',').map((n) => n.trim()).filter((n) => n && !/^type |^LucideIcon$|^LucideProps$/.test(n));
      seen += icons.length;
      if (icons.length && build(`import { ${icons.join(', ')} } from 'lucide-react-native';`).includes("'lucide-react-native'")) left.push(file);
    }
  }
  expect(seen).toBeGreaterThan(100);
  expect(left).toEqual([]);
});
