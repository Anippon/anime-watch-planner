import { useEffect, useState } from "react";
import { getNetworkMode, networkReady, subscribeNetworkMode } from "@/lib/network-policy";
import { savedPoster } from "@/lib/disk";
import { Image } from "expo-image";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { Modal, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Text } from "@/components/ui/Text";

export function ImageViewer({uri,label,open,onClose}:{uri:string;label:string;open:boolean;onClose:()=>void}){
  const [networkMode,setNetworkMode]=useState(getNetworkMode);
  useEffect(()=>{void networkReady().then(()=>setNetworkMode(getNetworkMode()));return subscribeNetworkMode(()=>setNetworkMode(getNetworkMode()));},[]);
  const localUri=uri?savedPoster(uri):uri;
  const blocked=networkMode==="offline"&&/^https?:\/\//i.test(localUri);
  const [zoom,setZoom]=useState(1);
  const [failed,setFailed]=useState(false);
  const [attempt,setAttempt]=useState(0);
  const {width,height}=useWindowDimensions();
  const pinchScale=useSharedValue(1);
  const pinchStart=useSharedValue(1);
  useEffect(()=>{
    setZoom(1);
    pinchScale.value=1;
    setFailed(false);
    setAttempt(0);
  },[uri,open,pinchScale]);
  const pinch=Gesture.Pinch()
    .onStart(()=>{pinchStart.value=pinchScale.value;})
    .onUpdate(event=>{pinchScale.value=Math.min(4,Math.max(0.25,pinchStart.value*event.scale));})
    .onEnd(()=>{
      const absolute=Math.min(4,Math.max(1,zoom*pinchScale.value));
      const snapped=Math.min(4,Math.max(1,Math.round(absolute*2)/2));
      pinchScale.value=withSpring(1);
      runOnJS(setZoom)(snapped);
    });
  const pinchStyle=useAnimatedStyle(()=>({transform:[{scale:pinchScale.value}]}));
  const setZoomLevel=(value:number)=>{
    setZoom(Math.min(4,Math.max(1,value)));
    pinchScale.value=1;
  };
  const close=()=>{setZoomLevel(1);setFailed(false);onClose();};
  const control=(name:string,action:()=>void,disabled=false)=><Pressable accessibilityRole="button" accessibilityLabel={name==="+"?"Acercar":name==="−"?"Alejar":name.endsWith("%")?"Restablecer zoom":name} accessibilityState={{disabled}} disabled={disabled} onPress={action} style={{padding:12,opacity:disabled?0.4:1}}><Text style={{color:"#fff",fontSize:16}}>{name}</Text></Pressable>;
  const imageWidth=Math.max(1,width*zoom);
  const imageHeight=Math.max(1,(height-180)*zoom);
  return <Modal visible={open} onRequestClose={close} animationType="fade">
    <SafeAreaView style={{flex:1,backgroundColor:"#000"}}>
      <View style={{flexDirection:"row",justifyContent:"space-between",alignItems:"center"}}>
        {control("Cerrar ✕",close)}
        {control("−",()=>setZoomLevel(zoom-0.5),zoom===1)}
        {control(Math.round(zoom*100)+"%",()=>setZoomLevel(1))}
        {control("+",()=>setZoomLevel(zoom+0.5),zoom===4)}
      </View>
      {blocked?<View style={{flex:1,justifyContent:"center",alignItems:"center"}}><Text style={{color:"#fff"}}>Imagen aún no guardada. Activa la conexión para consultarla.</Text></View>:failed?<View style={{flex:1,justifyContent:"center",alignItems:"center"}}><Text style={{color:"#fff"}}>No se pudo cargar la imagen.</Text>{control("Reintentar",()=>{setFailed(false);setAttempt(v=>v+1);})}</View>:
      <ScrollView style={{flex:1}} horizontal scrollEnabled={zoom>1}>
        <ScrollView scrollEnabled={zoom>1} nestedScrollEnabled style={{width:imageWidth}} contentContainerStyle={{minHeight:imageHeight,justifyContent:"center"}}>
          <GestureDetector gesture={pinch}>
            <Animated.View style={[{width:imageWidth,height:imageHeight},pinchStyle]}>
              <Image key={attempt} accessibilityLabel={label} cachePolicy="memory-disk" source={{uri:localUri}} contentFit="contain" onError={()=>setFailed(true)} style={{width:"100%",height:"100%"}}/>
            </Animated.View>
          </GestureDetector>
        </ScrollView>
      </ScrollView>}
      <Text style={{color:"#fff",textAlign:"center",padding:12}}>{label}</Text>
    </SafeAreaView>
  </Modal>;
}

