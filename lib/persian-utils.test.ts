import test from 'node:test';
import assert from 'node:assert/strict';
import {
  toPersianDigits,
  toEnglishDigits,
  createSeededRng,
  hashString,
  extractJsonFromText,
  parseDataUrl,
  buildExportFilename,
} from './persian-utils';

test('toPersianDigits converts ASCII and Arabic-Indic digits', () => {
  assert.equal(toPersianDigits('Question 12: x = 3.5'), 'Question ۱۲: x = ۳.۵');
  assert.equal(toPersianDigits('٠١٢٣٤٥٦٧٨٩'), '۰۱۲۳۴۵۶۷۸۹');
  assert.equal(toPersianDigits(405), '۴۰۵');
});

test('toEnglishDigits converts Persian digits back to ASCII', () => {
  assert.equal(toEnglishDigits('سوال ۱۴ جواب ۲۵'), 'سوال 14 جواب 25');
});

test('seeded RNG is deterministic for identical seeds', () => {
  const seed = hashString('keshande-q1');
  const rngA = createSeededRng(seed);
  const rngB = createSeededRng(seed);
  assert.equal(rngA(), rngB());
  assert.equal(rngA(), rngB());
  assert.equal(rngA(), rngB());
});

test('extractJsonFromText extracts JSON inside markdown code fences', () => {
  const raw = 'نتیجه تحلیل:\n```json\n{"title":"ریاضی","count":3}\n```\nپایان.';
  const parsed = extractJsonFromText<{ title: string; count: number }>(raw);
  assert.deepEqual(parsed, { title: 'ریاضی', count: 3 });
});

test('extractJsonFromText handles plain JSON and returns null on garbage', () => {
  assert.deepEqual(extractJsonFromText('{"ok":true}'), { ok: true });
  assert.equal(extractJsonFromText('no json here'), null);
});

test('parseDataUrl extracts mime type and base64 content', () => {
  const parsed = parseDataUrl('data:image/jpeg;base64,abc123==');
  assert.deepEqual(parsed, { mimeType: 'image/jpeg', base64: 'abc123==' });
  assert.equal(parseDataUrl('not-a-data-url'), null);
});

test('buildExportFilename sanitizes unsafe characters', () => {
  assert.equal(buildExportFilename('آزمون ریاضی/فصل ۲'), 'keshande-آزمون-ریاضی-فصل-۲.jpg');
  assert.equal(buildExportFilename(''), 'keshande-keshande-sheet.jpg');
});
