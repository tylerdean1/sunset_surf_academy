const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const ts = require('typescript');
const booking = { id: 'booking-123', customerName: 'Sample Client', customerPhone: '555-0100', lessonName: 'Beginner', date: '2027-01-05', timeLabels: ['10:30 AM', '11:00 AM'], customerEmail: 'private@example.com', notes: 'private' };

function load(env, fetch) {
  const module = { exports: {} };
  const file = path.join(__dirname, '..', 'lib', 'server', 'bookingSms.ts');
  const output = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  vm.runInNewContext(output, { module, exports: module.exports, process: { env }, fetch, AbortSignal, encodeURIComponent });
  return module.exports;
}

test('missing configuration does not make a provider request', async () => {
  const sms = load({}, () => { throw new Error('unexpected provider call'); });
  assert.equal((await sms.sendBookingSms(booking)).status, 'unconfigured');
});
test('provider gets a stable idempotency key, fixed recipient, and minimal booking data', async () => {
  const calls = [];
  const sms = load({ OPENSMS_API_KEY: 'test-key', BOOKING_SMS_TO: '+15555550123' }, async (url, options) => {
    calls.push({ url, options });
    return { status: 202, json: async () => ({ id: 'job-1', status: 'pending' }) };
  });
  assert.equal((await sms.sendBookingSms(booking)).id, 'job-1');
  await sms.sendBookingSms(booking);
  assert.equal(calls[0].url, 'https://opensms.dev/api/v1/messages');
  assert.equal(calls[0].options.headers['Idempotency-Key'], calls[1].options.headers['Idempotency-Key']);
  const body = JSON.parse(calls[0].options.body);
  assert.equal(body.to, '+15555550123');
  for (const field of ['Sample Client', '555-0100', 'Beginner', '2027-01-05', '10:30 AM', '11:00 AM']) assert.ok(body.message.includes(field));
  assert.ok(!body.message.includes('private'));
});
test('a rejected or ambiguous request is not marked accepted', async () => {
  const env = { OPENSMS_API_KEY: 'test-key', BOOKING_SMS_TO: '+15555550123' };
  assert.equal((await load(env, async () => ({ status: 409, json: async () => ({}) })).sendBookingSms(booking)).status, 'failed');
  assert.equal((await load(env, async () => { throw new Error('timeout'); }).sendBookingSms(booking)).status, 'failed');
});
