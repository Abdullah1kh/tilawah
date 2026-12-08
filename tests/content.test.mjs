import test from 'node:test';
test('bundled Quran is complete, aligned and unmodified',async()=>{await import('../scripts/verify-content.mjs');});
