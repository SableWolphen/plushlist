// Only store IDs and purchase ownership. Drawings and catalog metadata aren't
// player data. Seasonal availability never limits the use of an owned item.
const shells=[
 // id, name, cost, surface, drawing, main, accent, optional season
 ["wall-honey-linen","Honey Linen",35,"wall","linen","#f7e7c8","#d9b678"],
 ["wall-sprig","Little Sprigs",55,"wall","sprig","#e5e9ca","#769260"],
 ["wall-rose-check","Rose Gingham",55,"wall","check","#f9e5e5","#d99ba6"],
 ["wall-blue-scallop","Blue Scallops",180,"wall","scallop","#e4edf3","#7998a9"],
 ["wall-petal-rain","Petal Rain",65,"wall","petal","#f9e7eb","#da94ad","spring"],
 ["wall-cider-leaves","Cider Leaves",65,"wall","leaf","#fae5ca","#b16d3c","fall"],
 ["floor-maple","Honey Maple",35,"floor","plank","#ddb492","#916344"],
 ["floor-walnut","Warm Walnut",55,"floor","plank","#ac795b","#704a39"],
 ["floor-biscuit-tile","Biscuit Tile",190,"floor","tile","#edcaa1","#926b50"],
 ["floor-rose-parquet","Rose Parquet",340,"floor","parquet","#dfae9c","#95664e"],
 ["floor-sandstone","Seashell Tile",80,"floor","tile","#e8d0ab","#9e9072","summer"],
 ["floor-frost-check","Frost Check",80,"floor","tile","#bbd2dc","#66899c","winter"],
 ["window-story-arch","Storybook Arch",40,"window","arch","#b68557","#f6daad"],
 ["window-round","Button Window",65,"window","round","#a47a54","#f1d8b5"],
 ["window-cottage","Cottage Casement",190,"window","square","#8d9d68","#e7e7b5"],
 ["window-petal","Petal Porthole",340,"window","petal","#c08499","#f5cdd9"],
 ["window-sunset","Sunset Fanlight",100,"window","fan","#ca8b62","#fadb9c","summer"],
 ["window-frost","Frosted Porthole",100,"window","round","#7896a8","#e6f1f5","winter"],
 ["wall-bloom-stitch","Bloom Stitch Wallpaper",55,"wall","petal","#f3e5ea","#ba7c95","spring"],
 ["window-blossom-frame","Blossom Window",95,"window","petal","#dbabbb","#fce1e0","spring"],
 ["floor-shore-tile","Shoreline Tiles",65,"floor","tile","#c6dccc","#619396","summer"],
 ["window-seashell-arch","Seashell Window",95,"window","fan","#dbc18c","#f3e2ca","summer"],
 ["wall-maple-stitch","Maple Stitch Wallpaper",55,"wall","leaf","#ead1ad","#ad7455","fall"],
 ["window-cider-frame","Cider Frame",90,"window","square","#a66e48","#e0a963","fall"],
 ["floor-frost-parquet","Frosted Parquet",65,"floor","parquet","#c8d7e1","#7e93ab","winter"],
 ["window-snowbell-round","Snowbell Window",95,"window","round","#8aa6c4","#e1ecf2","winter"],
];
const furniture=[
 // id, name, cost, design, color, trim, placement, optional season
 ["decor-button-rug","Button Rug",40,"rug","#a7bd91","#69835d","ground"],
 ["decor-tea-table","Tea Table",55,"table","#c89568","#8a5838","ground"],
 ["decor-cushion","Peach Cushion",25,"cushion","#efb1a4","#ad685d","ground"],
 ["decor-sleep-basket","Nap Basket",80,"basket","#d4a56a","#996e44","ground"],
 ["decor-rose-chair","Rose Reading Chair",220,"chair","#e3a1a3","#9e5c65","ground"],
 ["decor-little-lamp","Honey Floor Lamp",175,"lamp","#f5cc78","#ac713f","ground"],
 ["decor-ladder","Storybook Shelf",330,"shelf","#b88866","#7f543e","ground"],
 ["decor-greenhouse-print","Fern Print",30,"frame","#9fba85","#694f34","wall"],
 ["decor-moon-print","Moon Print",35,"frame","#a5abce","#6c618d","wall"],
 ["decor-quilted-bed","Quilted Daybed",625,"bed","#cc9bba","#875a7b","ground"],
 ["decor-petal-vase","Petal Vase",40,"vase","#e49fb7","#ab617c","shelf","spring"],
 ["decor-wildflower-print","Wildflower Print",35,"frame","#dec1a3","#a46980","wall","spring"],
 ["decor-shell-cushion","Shell Cushion",35,"cushion","#f2b5ab","#ad747d","ground","summer"],
 ["decor-tidepool-print","Tidepool Print",35,"frame","#89bdcb","#4c7988","wall","summer"],
 ["decor-pumpkin-lamp","Amber Pumpkin Lamp",75,"pumpkin","#e4a457","#9b582e","ground","fall"],
 ["decor-cider-print","Cider Leaf Print",35,"frame","#e2aa79","#985f40","wall","fall"],
 ["decor-acorn-stool","Acorn Stool",55,"stool","#a7774e","#805c3e","ground","fall"],
 ["decor-snow-globe","Little Snow Globe",55,"globe","#b0cddd","#789bad","shelf","winter"],
 ["decor-frost-print","Frost Fern Print",35,"frame","#c2d8e3","#718aab","wall","winter"],
 ["decor-knitted-rug","Snowflake Rug",65,"rug","#bdc9da","#778aa9","ground","winter"],
 ["decor-seasonal-petal-lamp","Petal Lamp",75,"season-petal-lamp","#ecacbc","#67835e","shelf","spring"],
 ["decor-seasonal-fern-pot","Fern Pot",35,"plant","#95b474","#506641","shelf","spring"],
 ["decor-seasonal-beach-basket","Beach Basket",65,"basket","#eac583","#91714d","ground","summer"],
 ["decor-seasonal-coral-pad","Coral Throw Pillow",35,"cushion","#f2aca4","#af6a68","ground","summer"],
 ["decor-seasonal-cider-bookshelf","Cider Bookshelf",90,"shelf","#c58d54","#76503a","ground","fall"],
 ["decor-seasonal-cider-stool","Butterscotch Stool",40,"stool","#d8aa62","#8a6c40","ground","fall"],
 ["decor-seasonal-snowglobe-lamp","Snowglobe Lamp",75,"season-snowglobe-lamp","#c3d8e7","#695777","shelf","winter"],
 ["decor-seasonal-mitten-rug","Mitten Rug",35,"rug","#a8b7d7","#6b749f","ground","winter"],
];
const looks=[
 // key, name, cost, wardrobe group, silhouette, base, embroidery, optional season
 ["honey-cap","Honey Pocket Cap",45,"hats","cap","#e9b36d","#9a664a"],
 ["mint-hood","Mint Pillow Hood",65,"hats","hood","#a8c69b","#557966"],
 ["poppy-hat","Poppy Picnic Hat",60,"hats","cap","#d99d9d","#9e5c69"],
 ["violet-sleep","Violet Night Cap",70,"hats","night","#a9a8d4","#6d668c"],
 ["daisy-snap","Daisy Snap",25,"clips","flower","#f5d47b","#a37642"],
 ["rain-pin","Raindrop Pin",30,"clips","drop","#9ecee1","#507d92"],
 ["quilt-bow","Patchwork Bow",35,"clips","bow","#dda0ac","#93586d"],
 ["button-clip","Gingham Button Clip",30,"clips","button","#b4ca94","#607d5b"],
 ["pear-kerchief","Pear Kerchief",40,"cozy","kerchief","#bdcc88","#6d854c"],
 ["cocoa-scarf","Cocoa Cable Scarf",55,"cozy","scarf","#c19175","#815843"],
 ["butter-vest","Butter Button Vest",170,"cozy","vest","#eac877","#a47c4a"],
 ["moss-overalls","Moss Overalls",290,"cozy","vest","#a2b68f","#627a59"],
 ["raincoat","Puddle Raincoat",120,"costumes","coat","#ead287","#a08145"],
 ["stargazer","Pocket Stargazer",575,"costumes","coat","#9e9cc4","#625881"],
 ["petal-bow","Petal Bow",35,"clips","bow","#efb1c7","#a45c7a","spring"],
 ["bloom-hood","Garden Bloom Hood",80,"hats","hood","#e2acba","#967184","spring"],
 ["sun-snap","Sunbeam Snap",30,"clips","flower","#ffd481","#a66b38","summer"],
 ["surf-scarf","Surfside Scarf",55,"cozy","scarf","#94c8ca","#557f89","summer"],
 ["acorn-vest","Acorn Patch Vest",80,"cozy","vest","#c78d62","#8a5438","fall"],
 ["maple-clip","Maple Leaf Clip",30,"clips","leaf","#dc9d64","#996038","fall"],
 ["snow-pin","Flurry Pin",30,"clips","snow","#b4d5e5","#608c9e","winter"],
 ["mitten-hood","Snow Day Hood",80,"hats","hood","#bdcae1","#7387a0","winter"],
 ["seasonal-sunshower","Sunshower Raincoat",115,"costumes","coat","#ecc557","#92622f","spring"],
 ["seasonal-sunshower-clip","Petal Barrette",30,"clips","flower","#f2acc0","#92622f","spring"],
 ["seasonal-shoreline","Sailor Set",100,"costumes","coat","#8db4ce","#385c85","summer"],
 ["seasonal-shoreline-clip","Seaglass Pin",30,"clips","flower","#94c9af","#385c85","summer"],
 ["seasonal-acorn-knit","Acorn Knit",100,"costumes","coat","#bf7753","#80482f","fall"],
 ["seasonal-acorn-knit-clip","Acorn Button Clip",30,"clips","flower","#d4a25e","#80482f","fall"],
 ["seasonal-snow-cape","Snowbell Hood",115,"costumes","coat","#a1b7dd","#4f6497","winter"],
 ["seasonal-snow-cape-clip","Ice Crystal Clip",30,"clips","flower","#a3c4de","#4f6497","winter"],
];
// Evergreen Plus sets. Existing monthly and seasonal stock remains separate.
export const PLUS_SHOP_COLLECTIONS=Object.freeze([
 ["honey-nook","Honey Nook"],["clover-club","Clover Club"],
 ["moon-milk","Moon Milk"],["strawberry-picnic","Strawberry Picnic"],
].map(Object.freeze));
const plusRoom=[
 ["decor-plus-honey-rug","Honeycomb Rug",40,"honey-rug","#efb549","#815026","honey-nook"],
 ["decor-plus-honey-lamp","Honey Glow Lamp",65,"honey-lamp","#ffe097","#815026","honey-nook"],
 ["decor-plus-clover-rug","Leaf Reading Rug",40,"leaf-rug","#79ad73","#476342","clover-club"],
 ["decor-plus-clover-lamp","Sprout Lamp",60,"sprout-lamp","#c8e393","#476342","clover-club"],
 ["decor-plus-moon-rug","Cloud Nap Rug",45,"cloud-rug","#c9b0ec","#614576","moon-milk"],
 ["decor-plus-moon-lamp","Crescent Light",70,"crescent-lamp","#f8e1a8","#614576","moon-milk"],
 ["decor-plus-berry-rug","Gingham Picnic Rug",45,"gingham-rug","#e08091","#8e3f52","strawberry-picnic"],
 ["decor-plus-berry-lamp","Berry Basket Lamp",65,"berry-lamp","#ffbcbc","#8e3f52","strawberry-picnic"],
 ["decor-plus-fern-cushion","Fern Cushion",30,"cushion","#b6c78a","#58733e","clover-club"],
 ["decor-plus-starry-lamp","Starry Lamp",45,"star-lamp","#e8c0ef","#775591","moon-milk"],
 ["decor-plus-berry-basket","Berry Basket",40,"basket","#e59b77","#814639","strawberry-picnic"],
 ["decor-plus-honey-reading-lamp","Honey Reading Lamp",45,"lamp","#f4c16e","#885136","honey-nook"],
];
const plusLooks=[
 ["plus-honey-duffle","Honey Duffle",75,"costumes","coat","#efb549","#815026","honey-nook"],
 ["plus-clover-beret","Clover Beret",45,"hats","cap","#79ad73","#476342","clover-club"],
 ["plus-moon-snood","Moon Snood",55,"cozy","scarf","#9d80c9","#614576","moon-milk"],
 ["plus-berry-bow","Berry Bow",30,"clips","bow","#e08091","#8e3f52","strawberry-picnic"],
 ["plus-clover-cap","Clover Cap",35,"hats","cap","#7eb168","#476342","clover-club"],
 ["plus-daisy-clip","Daisy Hair Clip",25,"clips","flower","#f7e6ac","#7f602e","clover-club"],
 ["plus-moon-pin","Moon Pin",25,"clips","moon","#e5d4fa","#614576","moon-milk"],
 ["plus-picnic-bandana","Picnic Bandana",35,"cozy","kerchief","#f0a7b4","#8e3f52","strawberry-picnic"],
 ["plus-honeybee-clip","Honeybee Clip",25,"clips","bee","#edb348","#815026","honey-nook"],
 ["plus-waffle-snood","Waffle Snood",40,"cozy","scarf","#dfad76","#815026","honey-nook"],
];
export const SHOP_DETAILS=Object.freeze(Object.fromEntries([
 ...shells.map(([id,, ,surface,design,fill,trim,season])=>[id,{surface,design,fill,trim,season}]),
 ...furniture.map(([id,,,design,fill,trim,placement,season])=>[id,{design,fill,trim,placement,season}]),
 ...looks.map(([key,,,,design,fill,trim,season])=>["wardrobe-stitch-"+key,{design,fill,trim,season}]),
 ...plusRoom.map(([id,,cost,design,fill,trim,plusCollection])=>[id,{design,fill,trim,placement:"ground",plusCollection,plusCost:cost}]),
 ...plusLooks.map(([key,,cost,,design,fill,trim,plusCollection])=>["wardrobe-stitch-"+key,{design,fill,trim,plusCollection,plusCost:cost}]),
].map(([id,details])=>[id,Object.freeze(details)])));
export const MORE_ROOM_ITEMS=Object.freeze([
 ...shells.map(([id,name,cost,surface])=>[id,name,null,cost,surface,false]),
 ...furniture.map(([id,name,cost,, , ,placement])=>[id,name,null,cost,placement==="ground"?"furniture":"decor",false]),
 ...plusRoom.map(([id,name,cost])=>[id,name,null,cost,"furniture",false]),
].map(Object.freeze));
export const MORE_WEARABLE_ITEMS=Object.freeze([...looks,...plusLooks].map(([key,name,cost,group])=>Object.freeze(["wardrobe-stitch-"+key,name,null,cost,group,key==="seasonal-sunshower"||key==="seasonal-snow-cape"])));

// Existing goal records keep their ID; the balance hint follows the same price
// as the current catalog, even when the goal was saved in an earlier version.
const pricedItems = new Map([...MORE_ROOM_ITEMS, ...MORE_WEARABLE_ITEMS].map(item=>[item[0],item]));
export function currentShopGoalInfo(id, prior) {
  const item=pricedItems.get(id);
  return item ? {name:item[1],cost:item[3]} : prior;
}
