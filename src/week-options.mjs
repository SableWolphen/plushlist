export const goals = ["Make time for rest", "Get organized", "Move more", "Connect with friends", "Start a creative project"];
export const minutes = [5, 10, 20, 30];

export function localPlan(goal,time){
  const ideas=[
    ["Find a comfortable seat","Take a screen-free break","Revisit your favorite quiet spot"],
    ["Clear a small surface","Sort one pile","Set out tomorrow’s essentials"],
    ["Pick a comfortable movement","Try it at your own pace","Repeat the part you enjoyed"],
    ["Choose someone to reach out to","Send a short hello","Suggest a time to catch up"],
    ["Gather your materials","Make one rough sketch or draft","Add a detail you like"]
  ][goals.indexOf(goal)];
  return "This week I want to "+goal.toLowerCase()+". I’ll set aside up to "+time+" minutes on three days.\n"+ideas.map((s,i)=>(i+1)+". "+s+".").join("\n");
}

export const weeklyRatingOptions = [
  ["not_really", "Not really"], ["a_little", "A little"], ["okay", "It was okay"],
  ["pretty_good", "Pretty good"], ["yes", "I did it"],
];
