import { trails } from "../plushworld.mjs";

// A continuous embroidered trail winds between eight stops. Every stop is
// a native button, so map navigation remains usable with text zoom or TalkBack.
const symbols={
  cottage:<><path d="M17 32H64V69H17Z" fill="#ffdeb5"/><path d="M8 37L36 10Q40 6 44 10L72 37H60L40 21L20 37Z" fill="#ee8a8d"/><path d="M32 68V51a8 8 0 1 1 16 0v17" fill="#ae746c"/><circle cx="44" cy="57" r="1"/></>,
  garden:<><path d="M40 62V24M40 55Q13 54 14 34Q34 32 40 55M40 52Q43 33 63 33Q64 51 40 52" fill="#88caa1"/><path d="M21 55H59L54 72H26Z" fill="#e4986c"/>{[0,72,144,216,288].map(r=><ellipse key={r} transform={"rotate("+r+" 40 23)"} cx="40" cy="13" rx="8" ry="11" fill="#f9a9b6"/>)}<circle cx="40" cy="23" r="8" fill="#ffe78c"/></>,
  forest:<>{[23,56,40].map((x,i)=><g key={x} transform={"translate("+x+" "+(i===2?4:13)+")"}><path d="M-4 41H4V57H-4Z" fill="#a16a60"/><path d="M0 0L-15 24H-10L-21 43H21L10 24H15Z" fill={i===2?"#9dd995":"#58b997"}/></g>)}</>,
  dream:<><path d="M54 9A30 30 0 1 0 72 49Q28 53 54 9" fill="#ffde8d"/><path d="M62 10L66 22L76 25L66 29L62 40L58 29L48 25L58 22Z" fill="#fff3bb"/><path d="M14 67Q0 55 18 50C18 31 46 30 49 48Q66 42 64 58Q78 66 63 68Z" fill="#fff1fe"/></>,
  beach:<><path d="M7 63Q25 53 39 63T73 63V70Q52 76 39 69T7 70Z" fill="#7dd5eb"/><path d="M15 54H69Q62 67 26 61Z" fill="#cf9471"/><path d="M40 52V8L13 48H40" fill="#fff4d5"/><path d="M46 19L66 47H46Z" fill="#fd9893"/></>,
  library:<><path d="M10 18Q25 12 40 24Q56 12 70 18V62Q56 57 40 68Q24 57 10 62Z" fill="#c89be4"/><path d="M14 12Q28 9 40 20Q53 9 66 12V54Q54 51 40 61Q26 50 14 54Z" fill="#fff3db"/><path d="M40 20V61M20 25L32 29M20 35L32 39M48 29L59 25M48 39L59 35" fill="none"/></>,
  camp:<><path d="M8 65L40 13L72 65Z" fill="#ffc66c"/><path d="M25 65L40 39L55 65Z" fill="#945d70"/><path d="M40 19V3L63 10L40 16" fill="#fa9090"/></>,
  park:<><path d="M15 67V44M65 67V44M8 55H72V46H8Z" fill="#e0a277"/><path d="M40 47C-7 22 29 -6 40 15C51 -6 87 22 40 47Z" fill="#ff9cb0"/></>
};
export function PatchIcon({id}){
  return <svg className="pw-icon" viewBox="0 0 80 80" aria-hidden="true" stroke="#573952" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round">{symbols[id]}</svg>;
}

export function WorldMap({onChoose}){
  return <nav className="pw-map" aria-label="PlushWorld places">
    <svg className="pw-path" viewBox="0 0 300 400" preserveAspectRatio="none" aria-hidden="true">
      <path d="M72 49Q134 21 223 52C325 100 214 148 152 148S-11 201 75 244Q128 270 225 250C308 250 298 351 220 351Q160 323 77 352" stroke="#fff4d9" fill="none" strokeWidth="15" strokeLinecap="round"/>
      <path d="M72 49Q134 21 223 52C325 100 214 148 152 148S-11 201 75 244Q128 270 225 250C308 250 298 351 220 351Q160 323 77 352" stroke="#aa7356" fill="none" strokeWidth="2" strokeDasharray="5 7"/>
    </svg>
    {trails.map(place=><button type="button" key={place.id} onClick={()=>onChoose(place.id)} aria-label={place.title}>
      <PatchIcon id={place.id}/><span>{place.title}</span>
    </button>)}
  </nav>;
}
