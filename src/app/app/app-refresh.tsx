"use client";
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
export default function AppRefresh(){
 const router=useRouter(); const pathname=usePathname();
 useEffect(()=>{const refresh=()=>{if(document.visibilityState!=="visible" || document.querySelector("dialog[open]") || document.activeElement?.matches("input,textarea,select"))return;router.refresh();};const timer=setInterval(refresh,15000);window.addEventListener("focus",refresh);return()=>{clearInterval(timer);window.removeEventListener("focus",refresh);};},[router,pathname]);
 return null;
}
