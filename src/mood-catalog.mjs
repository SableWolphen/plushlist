// Stable IDs match existing daily_check_ins rows. Change display copy here, not stored IDs.
export const CHECKIN_MOODS = [
  ["happy", "😊", "Happy", "#6CC24A"], ["calm", "😌", "Calm", "#35B8A6"], ["okay", "🙂", "Okay", "#F2C14E"],
  ["tired", "😴", "Tired", "#7FA7E0"], ["stressed", "😣", "Stressed", "#F29A4A"], ["anxious", "😟", "Anxious", "#F2A65A"],
  ["sad", "😢", "Sad", "#7C8DC2"], ["angry", "😠", "Angry", "#E8665E"], ["lonely", "🥺", "Lonely", "#B08AD9"],
  ["overwhelmed", "😫", "Overwhelmed", "#EE7F8F"], ["numb", "😶", "Numb", "#A3A0B5"], ["sick", "🤒", "Sick", "#9BB565"],
];

const primary = new Set(["happy", "calm", "okay", "tired", "stressed", "anxious"]);
export const MOOD_TONES = Object.fromEntries(CHECKIN_MOODS.map(([id, face, label, color]) => [id, { face, label, color }]));
export function moodLabel(id) {
  // Android 11 can ship WebView 83, before Object.hasOwn was available.
  return Object.prototype.hasOwnProperty.call(MOOD_TONES, id) ? MOOD_TONES[id].label : "";
}
export function visibleMoodChoices(expanded = false, savedId) {
  return CHECKIN_MOODS.filter(([id]) => expanded || primary.has(id) || id === savedId);
}
