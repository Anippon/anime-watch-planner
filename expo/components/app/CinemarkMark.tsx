import { Image } from "expo-image";
import { View } from "react-native";
import { Text } from "@/components/ui/Text";

const LOGO="https://www.cinemark.cl/images/logo-cinemark.png";

export function CinemarkMark({compact=false}:{compact?:boolean}){
  return <View accessibilityRole="image" accessibilityLabel="Cinemark Mallplaza Iquique" className="flex-row items-center gap-1">
    <Image source={{uri:LOGO}} contentFit="contain" style={{width:compact?70:92,height:compact?21:28}}/>
    {!compact?<Text className="text-[12px] text-muted-foreground">Mallplaza Iquique</Text>:null}
  </View>;
}
