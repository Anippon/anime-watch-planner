import { Linking, Pressable, Text } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { serviceBrand } from "@/lib/service-brand";
export function ServiceLink({url,label,service,accessibilityLabel,stretch=false}:{url:string;label:string;service?:string;accessibilityLabel?:string;stretch?:boolean}){
  const brand=serviceBrand(service,url);
  return <Pressable accessibilityRole="link" accessibilityLabel={accessibilityLabel??label} onPress={()=>void Linking.openURL(url)} style={({pressed})=>({flex:stretch?1:undefined,opacity:pressed?.75:1,borderWidth:1,borderColor:brand.color,borderRadius:14,overflow:"hidden"})}>
    <LinearGradient colors={[brand.bg,"#171821"]} start={{x:0,y:0}} end={{x:1,y:1}} style={{minHeight:44,paddingHorizontal:12,paddingVertical:5,flexDirection:"row",alignItems:"center",justifyContent:"center",gap:7}}>
      
      <Text style={{color:"#FFFFFF",fontWeight:"600",fontSize:12,flexShrink:1,textShadowColor:"#000000",textShadowOffset:{width:0,height:1},textShadowRadius:2}}>{label}</Text>
    </LinearGradient>
  </Pressable>;
}
