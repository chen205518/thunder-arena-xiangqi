export function getVoiceOwnerAfterMove(previousOwner, lastMove) {
  return lastMove?.captured ? lastMove.color : previousOwner;
}

export function canUseLiveMicrophone(gameVariant, voiceOwner, color) {
  return gameVariant === 'pro' && voiceOwner === color;
}
