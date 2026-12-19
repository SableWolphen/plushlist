const presets = Object.freeze([
  Object.freeze({ id: "tonight", label: "Check in with me tonight", type: "company", text: "Could you check in with me tonight?" }),
  Object.freeze({ id: "first-step", label: "Help me pick a first step", type: "practical_help", text: "Could you help me pick one small first step?" }),
]);

export const guardianOneAsks = presets;
export const findGuardianOneAsk = id => presets.find(ask => ask.id === id);
export const guardianOneAskLabel = (type, text) => presets.find(ask => ask.type === type && ask.text === text)?.label;
