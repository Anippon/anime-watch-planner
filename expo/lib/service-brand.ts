// Identidad visual de servicios externos; puro para poder probarlo sin módulos nativos.
const brands = [
  {name:"Crunchyroll",match:/crunchyroll/i,color:"#F47521",bg:"#653016",mark:"C"},
  {name:"Netflix",match:/netflix/i,color:"#E50914",bg:"#64151C",mark:"N"},
  {name:"Prime Video",match:/prime video|primevideo|amazon/i,color:"#00A8E1",bg:"#12465E",mark:"P"},
  {name:"Disney+",match:/disney/i,color:"#8394FF",bg:"#252E68",mark:"D+"},
  {name:"HIDIVE",match:/hidive/i,color:"#00B8DF",bg:"#12465E",mark:"H"},
  {name:"HBO Max",match:/hbo|(^|\.)max\.com/i,color:"#A78BFA",bg:"#352A5C",mark:"M"},
  {name:"Paramount+",match:/paramount/i,color:"#77BDF2",bg:"#1C3F63",mark:"P+"},
  {name:"Apple TV+",match:/tv\.apple|apple tv/i,color:"#CCCCCC",bg:"#292930",mark:"tv"},
  {name:"Universal+",match:/universal/i,color:"#84C6D7",bg:"#1F4650",mark:"U+"},
  {name:"YouTube Music",match:/music\.youtube|youtube music/i,color:"#FF4545",bg:"#581C24",mark:"♪"},
  {name:"YouTube",match:/youtube|youtu\.be/i,color:"#FF4545",bg:"#581C24",mark:"▶"},
  {name:"Spotify",match:/spotify/i,color:"#1ED760",bg:"#16462E",mark:"♪"},
  {name:"Apple Music",match:/music\.apple|apple music/i,color:"#FA526B",bg:"#602B40",mark:"♪"},
  {name:"AnimeThemes",match:/animethemes/i,color:"#A99BFF",bg:"#393052",mark:"♪"},
  {name:"Instagram",match:/instagram/i,color:"#E1306C",bg:"#562747",mark:"◎"},
  {name:"X",match:/(^|\.)twitter\.com$|^(www\.)?x\.com$/i,color:"#CCCCCC",bg:"#292930",mark:"X"},
  {name:"TikTok",match:/tiktok/i,color:"#25F4EE",bg:"#16464B",mark:"♪"},
  {name:"MyAnimeList",match:/myanimelist/i,color:"#7399ED",bg:"#243B69",mark:"MAL"},
];
const fallback={name:"",color:"#C8F500",bg:"#35421D",mark:"↗"};
const host=(url:string)=>{try{return new URL(url).hostname;}catch{return "";}};
/** El nombre del servicio manda; si falta, solo el dominio (nunca el texto buscado). */
export function serviceBrand(service:string|undefined,url:string){
  return brands.find(b=>b.match.test(service??""))??brands.find(b=>b.match.test(host(url)))??fallback;
}
