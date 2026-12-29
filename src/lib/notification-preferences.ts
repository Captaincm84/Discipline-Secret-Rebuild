import {useEffect,useState} from 'react';
import {eventReminderKey} from './account-notices';
const CHANGED='discipline-notification-settings';
export function useEventReminderPreference(scope:string) {
 const key=eventReminderKey(scope),[,refresh]=useState(0);
 useEffect(()=>{const changed=()=>refresh(n=>n+1);window.addEventListener(CHANGED,changed);window.addEventListener('storage',changed);return()=>{window.removeEventListener(CHANGED,changed);window.removeEventListener('storage',changed);};},[]);
 let enabled=false;try{enabled=localStorage.getItem(key)==='enabled';}catch{}
 const setEnabled=(value:boolean)=>{try{if(value)localStorage.setItem(key,'enabled');else localStorage.removeItem(key);window.dispatchEvent(new Event(CHANGED));}catch{}};
 return {enabled,setEnabled,key};
}
