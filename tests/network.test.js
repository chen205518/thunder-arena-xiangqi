import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/network.js', import.meta.url), 'utf8').replace("import { Peer } from 'peerjs';", 'const Peer = class {};');
const { OnlineRoom } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);

test('实时语音呼叫使用对方真实 Peer ID', () => {
  const room = new OnlineRoom({});
  const stream = { id: 'mic' };
  let calledId;
  room.peer = { call: id => { calledId = id; return { on() {} }; } };
  room.connected = true;
  room.remotePeerId = 'remote-peer-123';
  room.code = 'ABC123';
  assert.equal(room.startCall(stream), true);
  assert.equal(calledId, 'remote-peer-123');
});

test('接收方先注册 stream 监听再执行 answer', () => {
  const room = new OnlineRoom({ getMediaStream: () => ({ id: 'mic' }) });
  const events = [];
  const call = {
    answer() { events.push('answer'); },
    on(name) { events.push(name); },
  };
  room.attachMediaCall(call, true);
  assert.ok(events.indexOf('stream') < events.indexOf('answer'));
});
