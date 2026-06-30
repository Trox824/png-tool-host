import { writeFileSync } from 'node:fs';
import { extractPdfText, ANNEX_PDF } from './extract-pdf-text';

async function main() {
  const text = await extractPdfText(ANNEX_PDF);
  writeFileSync('/private/tmp/claude-501/-Users-tuanhungnguyen-Desktop-png-test-/b5da2609-ccb0-4cab-8391-1aa8e135ba98/scratchpad/annex_text.txt', text, 'utf8');
  console.log('Length:', text.length);
}
main().catch(e => { console.error(e); process.exit(1); });
