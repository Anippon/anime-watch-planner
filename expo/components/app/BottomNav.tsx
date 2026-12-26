import { usePathname,useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Pressable,View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AuditBox } from "./AuditBox";
import { Text } from "@/components/ui/Text";
import { useStore } from "@/lib/app-store";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

const tabs=[
  {path:"/",label:"Calendario",icon:"calendar"},
  {path:"/banca",label:"Banca",icon:"tray"},
  {path:"/pendientes",label:"Pendientes",icon:"clock"},
  {path:"/coleccion",label:"Colección",icon:"books.vertical"},
  {path:"/catalogo",label:"Catálogo",icon:"magnifyingglass"},
  {path:"/cuenta",label:"Ajustes",icon:"gearshape"},
] as const;
export function BottomNav(){
  const path=usePathname(),router=useRouter(),colors=useThemeColors(),{status}=useStore();
  if(status!=="ready"||!tabs.some(t=>t.path===path))return null;
  return <SafeAreaView edges={["bottom","left","right"]} style={{backgroundColor:colors.card,borderTopWidth:1,borderTopColor:colors.border}}>
    <View accessibilityRole="tablist" style={{flexDirection:"row",minHeight:57,paddingVertical:3}}>
      {tabs.map(t=>{
        const selected=t.path===path;
        return <AuditBox key={t.path} name={"tab-"+t.label} group="bottom-nav" tappable style={{flex:1}}><Pressable accessibilityRole="tab" accessibilityLabel={t.label} accessibilityState={{selected}} onPress={()=>{if(!selected)router.navigate(t.path);}}
          style={{minHeight:50,justifyContent:"center",alignItems:"center",gap:3}}>
          <SymbolView {...symbolProps(t.icon)} size={22} tintColor={selected?colors.primary:colors.mutedForeground}/>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{fontSize:10,fontWeight:selected?"700":"500",color:selected?colors.primary:colors.mutedForeground}}>{t.label}</Text>
        </Pressable></AuditBox>;
      })}
    </View>
  </SafeAreaView>;
}
