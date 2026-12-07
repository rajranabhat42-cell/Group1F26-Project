
const fs = require('node:fs');
const path = require('node:path');

const projectRoot = path.resolve(__dirname, '..');

const inputPath = path.join(
  projectRoot,
  'test-data',
  'Test Trip-2026-09-12.csv',
);

const outputPath = path.join(
  projectRoot,
  'src',
  'generated',
  'ProfessorTestTrip.ts',
);

if (!fs.existsSync(inputPath)) {
  console.error(
    'Professor test trip not found in test-data.',
  );
  process.exit(1);
}

const csv = fs.readFileSync(inputPath, 'utf8');

if (!csv.trim()) {
  console.error('Professor test trip CSV is empty.');
  process.exit(1);
}

// Generate an importable TypeScript module.
// JSON.stringify safely escapes line breaks and quotes.
const moduleContent = [
  '// Generated from the professor test trip.',
  '// Do not edit manually.',
  '',
  `export const PROFESSOR_TEST_TRIP_CSV = ${JSON.stringify(csv)};`,
  '',
].join('\n');

fs.mkdirSync(path.dirname(outputPath), {
  recursive: true,
});

fs.writeFileSync(
  outputPath,
  moduleContent,
  'utf8',
);

console.log('Professor test trip fixture generated.');
console.log('Output:', outputPath);
