export class VoiceGate {
  constructor() {
    this.moveNumber = null;
    this.reason = '';
  }

  get locked() {
    return this.moveNumber !== null;
  }

  lock(moveNumber, reason) {
    this.moveNumber = moveNumber;
    this.reason = reason;
  }

  release(moveNumber) {
    if (!this.locked || (moveNumber !== undefined && this.moveNumber !== moveNumber)) return false;
    this.moveNumber = null;
    this.reason = '';
    return true;
  }

  reset() {
    this.moveNumber = null;
    this.reason = '';
  }
}
