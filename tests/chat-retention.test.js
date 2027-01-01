const test = require('node:test');
const assert = require('node:assert/strict');

const chatRouter = require('../routes/chat');
const { getChatRetentionCutoff } = chatRouter._helpers;

test('getChatRetentionCutoff returns exactly 2 calendar months earlier', () => {
  const cutoff = getChatRetentionCutoff(new Date('2027-01-01T09:23:42.000Z'));
  assert.equal(cutoff.toISOString(), '2026-11-01T09:23:42.000Z');
});

test('getChatRetentionCutoff clamps end-of-month dates to February end without overflow', () => {
  const cutoff = getChatRetentionCutoff(new Date('2027-04-30T12:00:00.000Z'));
  assert.equal(cutoff.toISOString(), '2027-02-28T12:00:00.000Z');
});
