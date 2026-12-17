import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { RED } from '../src/rules.js';

const source = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');

function createModalContext() {
  const root = { innerHTML: '' };
  const backdrop = {
    listener: null,
    addEventListener(type, listener) { if (type === 'click') this.listener = listener; },
  };
  const context = vm.createContext({
    $: selector => selector === '#modal-root' ? root : backdrop,
  });
  vm.runInContext(source.slice(source.indexOf('let modalDismissible'), source.indexOf('function showHelp')), context);
  return { context, root, backdrop };
}

test('普通弹窗可以通过遮罩和 Escape 关闭', () => {
  const { context, root, backdrop } = createModalContext();
  context.modal('普通说明');
  backdrop.listener({ target: backdrop });
  assert.equal(root.innerHTML, '');
  context.modal('普通说明');
  context.dismissModal();
  assert.equal(root.innerHTML, '');
});

test('审批弹窗不会被误关闭，内部状态切换仍可正常关闭', () => {
  const { context, root, backdrop } = createModalContext();
  context.modal('暂停申请', '', false);
  backdrop.listener({ target: backdrop });
  assert.match(root.innerHTML, /暂停申请/);
  context.dismissModal();
  assert.match(root.innerHTML, /暂停申请/);
  context.closeModal();
  assert.equal(root.innerHTML, '');
});

test('暂停和悔棋审批均使用不可误关闭弹窗', () => {
  const nodes = new Map();
  const button = () => ({ addEventListener() {} });
  const calls = [];
  const context = vm.createContext({
    mode: 'local',
    myColor: RED,
    pendingPause: { requester: RED },
    pendingUndo: { requester: RED, plies: 2 },
    undoState: { [RED]: { used: 0, rejected: 0 } },
    isAiGame: () => false,
    undoColorName: () => '红方',
    toast() {},
    modal(...args) { calls.push(args); },
    $: selector => {
      if (!nodes.has(selector)) nodes.set(selector, button());
      return nodes.get(selector);
    },
  });
  vm.runInContext(source.slice(source.indexOf('function showUndoDialog'), source.indexOf('function respondUndo')), context);
  vm.runInContext(source.slice(source.indexOf('function showPauseDialog'), source.indexOf('function respondPause')), context);
  context.showUndoDialog();
  context.showPauseDialog();
  assert.equal(calls.length, 2);
  assert.equal(calls[0][2], false);
  assert.equal(calls[1][2], false);
});
