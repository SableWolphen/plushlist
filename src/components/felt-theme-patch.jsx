// Decorative appliques share one footprint. The world and the original Plush
// artwork remain unchanged, and the patch cannot receive pointer or keyboard input.
const patches = {
  none:["sun","M24 4l4 6 7-2 1 8 8 3-4 7 4 7-8 2-2 8-7-3-5 6-5-6-7 3-2-8-7-3 4-6-4-7 8-3 1-8 7 2z","M24 14c7 0 11 5 11 11s-5 11-11 11-11-4-11-11 4-11 11-11z"],
  soft:["lavender","M24 43C15 36 11 28 12 20c2 0 4 2 6 3-3-8 0-14 5-19 5 5 8 9 6 18 2-2 4-3 7-3 0 9-3 16-12 24z","M24 12v23m0-11-5-5m5 10 6-5"],
  pink:["heart","M24 41C21 38 5 29 5 18c0-12 13-15 19-6 6-9 19-6 19 6 0 11-16 20-19 23z",""],
  meadow:["clover","M23 42l-2-12C8 39 1 24 12 21 2 12 14 3 22 13 24 1 39 5 36 16c13-3 14 13 1 14-2 1-6 0-9-2l2 13z","M24 22l-9 6m9-6 8-11"],
  peach:["peach","M25 15C18 9 8 13 6 25c0 10 8 18 17 14 9 4 19-3 19-13 0-10-8-15-17-11z M24 12C25 5 31 4 36 5c-1 6-6 9-12 8z","M24 19c-4 4-5 10-2 15"],
  twilight:["moon","M31 5C9 1 0 29 17 40c11 7 22 2 26-8C25 36 17 17 31 5z",""],
  strawberry:["berry","M14 13 10 6l8 3 5-6 5 6 9-4-4 9c7 1 10 7 7 13-5 9-13 16-17 16-5 0-14-7-17-16-2-6 1-12 8-14z","M17 24h1m10 0h1m-6 7h1"],
  "soft-light":["cloud","M11 36c-13-1-11-19 2-20 2-13 21-12 23-1 13 0 15 19 1 21z",""],
  garden:["leaf","M8 32C10 18 23 7 42 6c-1 18-12 32-28 30l-4 7-5-3z","M12 35 33 14m-10 9 3 4m-3-4-1-5"],
  ocean:["shell","M24 44 8 31C-5 14 5 7 13 13 12 4 22 2 25 11c5-10 15-5 14 4 10-1 10 10 2 17z","M24 34 13 19m12 14V15m2 19 9-14"],
  autumn:["maple","M22 43v-7L8 33l3-6L4 13l11 4 2-8 5 5 4-11 5 11 5-4 1 9 8-4-4 13 2 5-17 4v6z","M23 33 15 23m9 9 9-10"],
  snow:["snowflake","M21 3h6v12l10-6 3 5-10 6 11 6-3 5-11-6v13h-6V25L10 31l-3-5 11-6-11-6 3-5 11 6z",""],
  galaxy:["star","M24 4l6 13 15 2-11 10 3 15-13-7-13 7 3-15L3 19l15-2z",""],
  lemonade:["lemon","M7 36c-7-13 13-34 27-29l5 1 1 5c9 15-12 35-26 29l-5 1z","M13 31c-1-7 7-15 14-16"],
  dino:["footprint","M17 28C6 24 4 14 10 14c5 0 7 6 11 5C20 8 22 3 27 4c5 0 3 9 4 13 4-2 6-7 10-5 7 4 0 14-10 19v9c0 6-12 7-14 1z",""],
  baby:["bow","M21 20C10 10 3 8 3 21c0 15 8 11 18 4h6c10 8 18 11 18-4 0-14-8-11-18-1z","M20 20v6m8-6v6"]
};

export function FeltThemePatch({world}){
  const [name,outline,detail]=patches[world==="baby-night"?"baby":world]||patches.none;
  return <svg className="pl-felt-theme-patch" data-patch={name} aria-hidden="true" focusable="false" viewBox="0 0 48 48" width="38" height="38">
    <path className="pl-felt-patch-fabric" d={outline}/>
    <path className="pl-felt-patch-thread" d={outline}/>
    {detail&&<path className="pl-felt-patch-detail" d={detail}/>}
  </svg>;
}
