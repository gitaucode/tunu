"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
export default function MessageReadState({conversationId,lastMessageId}:{conversationId:string;lastMessageId?:string}) {
 const router=useRouter();
 useEffect(()=>{let disposed=false; const markRead=async()=>{if(document.visibilityState!=="visible")return;try{const response=await fetch(`/api/messages/${conversationId}`,{method:"PATCH"});if(response.ok&&!disposed)router.refresh();}catch{/* Retry when the conversation receives another message or becomes visible. */}};void markRead();document.addEventListener("visibilitychange",markRead);return()=>{disposed=true;document.removeEventListener("visibilitychange",markRead);};},[conversationId,lastMessageId,router]);
 return null;
}
