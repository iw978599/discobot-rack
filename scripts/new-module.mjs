// npm run new-module -- <type> "<Name>" <job>
// Makes a module that works, with a test that fails until it has been made into something.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { JOBS, scaffold } from './scaffold.mjs';

const [type, name, job] = process.argv.slice(2);
try {
  const { files } = scaffold({ type, name, job }, readFileSync('src/modules/index.ts', 'utf8'));
  for (const file of Object.keys(files)) if (file !== 'src/modules/index.ts' && existsSync(file)) throw new Error(`${file} is there already.`);
  for (const [file, text] of Object.entries(files)) { writeFileSync(file, text); console.log(`wrote ${file}`); }
  console.log(`Now make test/${type}.module.test.ts say what it should do, watch it fail, and make it pass.`);
} catch (error) {
  console.error(`${error.message}\n\nnpm run new-module -- <type> "<Name>" <job>\njobs: ${JOBS.join(', ')}`);
  process.exit(1);
}
