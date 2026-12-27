import { Linking, Pressable, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { serviceBrand } from "@/lib/service-brand";
const brands = [
  {name:"Crunchyroll",match:/crunchyroll/i,color:"#F47521",bg:"#653016",mark:"C"},
  {name:"Netflix",match:/netflix/i,color:"#E50914",bg:"#64151C",mark:"N"},
  {name:"Prime Video",match:/prime video|primevideo|amazon/i,color:"#00A8E1",bg:"#12465E",mark:"P"},
  {name:"Disney+",match:/disney/i,color:"#8394FF",bg:"#252E68",mark:"D+"},
  {name:"HIDIVE",match:/hidive/i,color:"#00B8DF",bg:"#12465E",mark:"H"},
  {name:"YouTube Music",match:/music\.youtube|youtube music/i,color:"#FF4545",bg:"#581C24",mark:"♪"},
  {name:"YouTube",match:/youtube|youtu\.be/i,color:"#FF4545",bg:"#581C24",mark:"▶"},
  {name:"Spotify",match:/spotify/i,color:"#1ED760",bg:"#16462E",mark:"♪"},
  {name:"Apple Music",match:/music\.apple|apple music/i,color:"#FA526B",bg:"#602B40",mark:"♪"},
  {name:"AnimeThemes",match:/animethemes/i,color:"#A99BFF",bg:"#393052",mark:"♪"},
  {name:"Instagram",match:/instagram/i,color:"#E1306C",bg:"#562747",mark:"◎"},
  {name:"X",match:/twitter|https?:\/\/(www\.)?x\.com/i,color:"#CCCCCC",bg:"#292930",mark:"X"},
  {name:"TikTok",match:/tiktok/i,color:"#25F4EE",bg:"#16464B",mark:"♪"},
  {name:"MyAnimeList",match:/myanimelist/i,color:"#7399ED",bg:"#243B69",mark:"MAL"},
];
export function ServiceLink({url,label,service,accessibilityLabel,stretch=false}:{url:string;label:string;service?:string;accessibilityLabel?:string;stretch?:boolean}){
  const brand=serviceBrand(service,url);
  return <Pressable accessibilityRole="link" accessibilityLabel={accessibilityLabel??label} onPress={()=>void Linking.openURL(url)} style={({pressed})=>({flex:stretch?1:undefined,opacity:pressed?.75:1,borderWidth:1,borderColor:brand.color,borderRadius:10,overflow:"hidden"})}>
    <LinearGradient colors={[brand.bg,"#20212C"]} start={{x:0,y:0}} end={{x:1,y:1}} style={{minHeight:44,paddingHorizontal:10,paddingVertical:8,flexDirection:"row",alignItems:"center",justifyContent:"center",gap:7}}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Text style={{color:brand.color,fontWeight:"800",fontSize:14}}>{brand.mark}</Text></View>
      <Text style={{color:"#FFFFFF",fontWeight:"600",fontSize:13,flexShrink:1,textShadowColor:"#000000",textShadowOffset:{width:0,height:1},textShadowRadius:2}}>{label}</Text>
    </LinearGradient>
  </Pressable>;
}
