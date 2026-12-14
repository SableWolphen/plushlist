export const interests={
  snack:["Favorite snack","Apple slices","Warm toast","Berries","Cinnamon rolls","Popcorn","Sunflower seeds"],
  pastime:["Favorite hobby","Watching birds","Sketching clouds","Tending plants","Collecting stones","Stargazing","Folding paper"],
  favorite:["Our favorite activity","A little walk","A quiet pause","A bedtime story","One tiny step","A focus break"],
  sky:["Weather outside our window","Sunshine","Rain","Snow","Clouds"]
};
export const skyNotes={
  Rain:"The rain is tapping out a tune on our windowsill.",
  Snow:"I left two little paw prints in the snow.",
  Sunshine:"I saved you the sunny spot.",
  Clouds:"That cloud looks like a very sleepy bun."
};
export function seasonFor(date) {
  const month=Number(date?.slice(5,7));
  return [
    {name:"Snowlight",message:"I brought a warm blanket to the window."},
    {name:"Spring buds",message:"Our first little leaf is peeking out."},
    {name:"Firefly nights",message:"The fireflies left us a trail of tiny lights."},
    {name:"Golden leaves",message:"I found a leaf shaped like a paw."}
  ][Math.floor((month%12)/3)]||{name:"Cottage",message:"I saved a little spot for you."};
}

export function companionLetter(index,saved) {
  const item=(key,fallback)=>interests[key].slice(1).includes(saved[key])?saved[key].toLowerCase():fallback;
  const snack=item("snack","something sweet"),hobby=item("pastime","looking out of the window");
  return [
    ["A seat by the window","I have been saving this seat for you. We can start with something small or just sit here and watch the sky."],
    ["Picnic for two","I packed "+snack+" for our walk. We got as far as the front step and decided it was exactly the right place for a picnic."],
    ["Our quiet afternoon","We spent the afternoon "+hobby+". There was no need to hurry, and I liked it that way."],
    ["A tiny discovery","The first leaf on our path grew overnight, while we were both asleep. Rest gives us time for surprises."],
    ["The bookmark","I folded the corner of a page for us. Whenever you want to return, we can pick up right here."],
    ["The unfussy garden","Every flower here opens at its own time. I think the garden has the right idea."],
    ["A pocket for worries","I sewed a pocket into my scarf. There’s room for a worry if you want to put one down for a little while."],
    ["Our small tradition",item("favorite","A little time together")+" feels like home to me. I hope we keep finding small things we like."],
    ["A borrowed light","I carried the lantern for you today. If your hands are full, you can always ask for company."],
    ["A surprising path","The quickest way home was muddy, so we took the long way. We found a stream and made a friend."],
    ["Places we know","We’ve spent some days exploring and some days resting. My favorite part is getting to choose with you."],
    ["A drawer full of days","I kept a little patch from each day we spent together. Side by side, they make a beautiful home."]
  ][index];
}
