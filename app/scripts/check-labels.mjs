// Fails if the label order in the app differs from the one the model was trained with.
import { readFileSync } from 'node:fs';
const root = new URL('..', import.meta.url).pathname;
const py = JSON.parse(readFileSync(root + 'assets/model/labels.json', 'utf8'));
const ts = readFileSync(root + 'src/config/denominations.ts', 'utf8');
const app = [...ts.match(/LABELS = \[([\s\S]*?)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
if (JSON.stringify(py) !== JSON.stringify(app)) {
  console.error('Label mismatch!\n model:', py, '\n app:  ', app);
  process.exit(1);
}
console.log('Labels match:', app.join(', '));
