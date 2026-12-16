import { Peer } from 'peerjs';

const PREFIX = 'ling-arena-xq-v1-';
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const makeCode = () => Array.from({ length: 6 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join('');

export class OnlineRoom {
  constructor(callbacks) {
    this.callbacks = callbacks;
    this.peer = null;
    this.connection = null;
    this.mediaCall = null;
    this.remotePeerId = null;
    this.isHost = false;
    this.code = null;
    this.connected = false;
  }

  create() {
    this.isHost = true;
    this.code = makeCode();
    this.openPeer(PREFIX + this.code, () => {
      this.callbacks.onRoom?.(this.code);
      this.peer.on('connection', connection => {
        if (this.connection?.open) {
          connection.on('open', () => { connection.send({ type: 'full' }); connection.close(); });
          return;
        }
        this.attach(connection);
      });
    });
  }

  join(code) {
    this.isHost = false;
    this.code = code.toUpperCase();
    this.openPeer(undefined, () => {
      const connection = this.peer.connect(PREFIX + this.code, { reliable: true, serialization: 'binary' });
      const timeout = setTimeout(() => {
        if (!connection.open) {
          this.callbacks.onError?.('没有找到这个房间，请确认房间码或请房主重新创建');
          this.destroy();
        }
      }, 12000);
      connection.on('open', () => clearTimeout(timeout));
      this.attach(connection);
    });
  }

  openPeer(id, onOpen) {
    this.callbacks.onState?.('connecting');
    this.peer = id ? new Peer(id, { debug: 0 }) : new Peer({ debug: 0 });
    this.peer.on('open', onOpen);
    this.peer.on('call', call => this.attachMediaCall(call, true));
    this.peer.on('error', error => {
      const messages = {
        'unavailable-id': '房间码冲突，请重新创建',
        'peer-unavailable': '房间不存在或房主已离开',
        'network': '无法连接联机服务，请检查网络后重试',
        'server-error': '联机服务暂时不可用，请稍后重试',
        'browser-incompatible': '当前浏览器不支持联机功能',
      };
      this.callbacks.onError?.(messages[error.type] || `联机失败：${error.type || '未知错误'}`);
    });
    this.peer.on('disconnected', () => {
      if (!this.peer.destroyed) this.peer.reconnect();
    });
  }

  attach(connection) {
    this.connection = connection;
    this.remotePeerId = connection.peer;
    let started = false;
    const handleOpen = () => {
      if (started) return;
      started = true;
      this.connected = true;
      this.callbacks.onState?.('connected');
      this.callbacks.onStart?.(this.isHost ? 'red' : 'black');
      connection.send({ type: 'ready' });
    };
    connection.on('open', handleOpen);
    if (connection.open) handleOpen();
    connection.on('data', data => {
      if (data?.type === 'ready') {
        handleOpen();
        return;
      }
      this.callbacks.onData?.(data);
    });
    connection.on('close', () => {
      this.connected = false;
      this.callbacks.onState?.('disconnected');
      this.callbacks.onDisconnect?.();
    });
    connection.on('error', () => this.callbacks.onError?.('连接中断，请重新进入房间'));
  }

  send(data) {
    if (!this.connection?.open) return false;
    this.connection.send(data);
    return true;
  }

  startCall(stream) {
    if (!this.peer || !this.connected || !stream || !this.remotePeerId) return false;
    this.attachMediaCall(this.peer.call(this.remotePeerId, stream), false);
    return true;
  }

  attachMediaCall(call, answer) {
    if (this.mediaCall) this.mediaCall.close();
    this.mediaCall = call;
    this.callbacks.onMediaState?.(answer ? '收到实时语音请求' : '正在发送实时语音');
    call.on('stream', stream => {
      this.callbacks.onMediaState?.('实时语音已连接');
      this.callbacks.onStream?.(stream);
    });
    call.on('close', () => {
      if (this.mediaCall === call) this.mediaCall = null;
      this.callbacks.onMediaState?.('实时语音已断开');
    });
    call.on('error', () => this.callbacks.onError?.('实时语音连接失败'));
    if (answer) call.answer(this.callbacks.getMediaStream?.());
  }

  stopCall() {
    if (this.mediaCall) {
      try { this.mediaCall.close(); } catch {}
      this.mediaCall = null;
    }
  }

  destroy() {
    this.stopCall();
    this.connected = false;
    try { this.connection?.close(); } catch {}
    try { this.peer?.destroy(); } catch {}
    this.peer = null;
    this.connection = null;
  }
}
