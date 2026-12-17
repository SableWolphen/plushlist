// Original, optional everyday practices. No answers, free text or inferred conditions are stored.
export const moments = [
  ["settle","Overwhelmed","Find one color","Pick a color in the room. Look for two places it appears. Feel the surface beneath you. If you like, choose one thing that can wait.","pause"],
  ["steady","Anxious","Notice your surroundings","You can keep your eyes open. Notice one steady object nearby, then a familiar sound. Move your fingers if that feels comfortable. Let your breath choose its own pace.","pause"],
  ["company","Lonely","A little company","Think of someone you feel safe around. A short hello is enough. If reaching out feels like too much, sit near something familiar instead. You decide what to share.","guardian"],
  ["motivate","Unmotivated","Make a starting line","Pick something you care about. What would its first ten seconds look like? Try just that part. You can stop after setting up.","focus"],
  ["rest","Exhausted","Put something down","Let your hands rest. Think of one optional thing you could leave for another day. Give yourself a moment with nothing to finish.","pause"],
  ["cool","Angry","Make a little space","If you can, step away from the conversation for a moment. Let your shoulders settle. Name what you need before you decide whether to respond.","pause"],
  ["sleep","Wide awake","An evening landing","Settle into a comfortable position. Notice where the blanket or chair supports you. You can let tomorrow’s plans wait. Choose a quiet sound, or rest in silence.","sleep"],
  ["start","Stuck","Start with one object","Look for the first thing you need. A pencil, a towel, a pair of shoes. Move it within reach. That can be the entire step.","focus"]
];
export const courses=[
  ["confidence","Build confidence",[
    "Notice a small decision you made for yourself today. What mattered about it?",
    "Think of a skill that used to feel hard. Remember a specific moment when it got a little easier.",
    "Choose a tiny promise you can keep today. Make it small enough to fit your actual energy.",
    "Describe one effort the way a kind friend might describe it.",
    "Choose a strength you used this week. Where would you like to use it again?"
  ]],
  ["emotion","Understand a feeling",[
    "If a feeling had a color today, which would you choose? A word is fine too.",
    "Notice where you feel comfortable or supported. Skip body awareness if you prefer to look around the room.",
    "Ask yourself what you needed just before the feeling appeared.",
    "Give yourself one moment before the next decision. You can change your mind.",
    "Pick one response that felt right for you. Keep it in mind for next time."
  ]],
  ["begin","Make starting easier",[
    "Choose one task. Name the smallest visible change that would count as a start.",
    "Put the first tool where you will see it when you need it.",
    "Choose an anchor. Try ‘after I put down my keys’ or another familiar action.",
    "Try a two-minute start. When the timer ends, choose whether to continue.",
    "Look back at what got in the way. Change one part of the setup for tomorrow."
  ]],
  ["recharge","Recover from a demanding week",[
    "Notice which moments have been asking the most of you. You don’t need to solve them all.",
    "Name one optional commitment you can simplify or postpone.",
    "Find a brief break that needs no preparation. A quiet window or a favorite song will do.",
    "Think of one practical way someone could help. You can ask when you feel ready.",
    "Protect a small stretch of unplanned time. Consider speaking to a professional if exhaustion is affecting daily life."
  ]],
  ["connect","Ease social worries",[
    "Picture one person or place where it feels comfortable to be yourself.",
    "Choose the amount of contact you want right now. Quiet company counts.",
    "Rehearse a short greeting privately. Sending it is optional.",
    "Practice a boundary you could use, such as ‘I need to head out soon.’",
    "Remember one moment of connection, however brief. What made it easier?"
  ]],
  ["winddown","Wind down for sleep",[
    "Choose an evening cue like putting down your keys or closing a book.",
    "Move one thing you need tomorrow into place. Leave the rest.",
    "Make one change to your surroundings that feels restful.",
    "Listen to a quiet sound, or read a short story. You can stop whenever you want.",
    "Choose the two steps that felt most comfortable and save them as an evening routine."
  ]],
  ["language","Soften self-talk",[
    "Notice a critical thought without arguing with it.",
    "Try beginning the sentence with ‘I’m noticing the thought that…’",
    "Describe what happened using only the facts you know.",
    "Imagine saying the same thing to a friend you care about. Which words would you change?",
    "Choose a kinder sentence that feels believable. You can use it again tomorrow."
  ]],
  ["independence","Practice independence",[
    "Choose one decision you would like to make for yourself.",
    "List two options in your head. What is one thing you value in each?",
    "Find one piece of information or one tool you need before you decide.",
    "Try the smallest reversible part of your plan. Asking for help is allowed.",
    "Notice what you handled yourself and what support you would choose next time."
  ]],
  ["kindness","Practice self-compassion",[
    "Name something that took effort today, even if nobody saw it.",
    "Give yourself the same time you would offer someone else on a difficult day.",
    "Try one small comfort, like a familiar texture, music or a quiet seat.",
    "Think of a time you began again. Notice what helped you return.",
    "Choose one kindness you would like to repeat. Rest is a valid choice."
  ]]
];

export function suggestedMoment(saved){
  const choices=Object.entries(saved.helpfulness||{}).sort(([a],[b])=>b.localeCompare(a));
  const seen=new Set();
  for(const [key,answer] of choices){
    const id=key.split("/")[1];
    if(seen.has(id))continue;
    seen.add(id);
    const item=moments.find(m=>m[0]===id);
    if(answer==="yes"&&item)return item;
  }
  return null;
}
