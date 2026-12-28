import { useRef, type TouchEvent } from "react";

// Respect scrolling tables, form controls and vertical page scrolling.
export function useHorizontalSwipe(onSwipe: (direction: -1 | 1) => void) {
  const start = useRef<{x:number;y:number}|null>(null);
  return {
    onTouchStart(event: TouchEvent<HTMLElement>) {
      start.current = null;
      if (event.touches.length !== 1) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest("input,textarea,select,[contenteditable=true],[role=slider],[data-swipe-ignore]")) return;
      let node = target;
      while (node && node !== event.currentTarget) {
        if (node instanceof HTMLElement && node.scrollWidth > node.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(node).overflowX)) return;
        node = node.parentElement;
      }
      start.current = {x:event.touches[0].clientX,y:event.touches[0].clientY};
    },
    onTouchEnd(event: TouchEvent<HTMLElement>) {
      const from = start.current; start.current = null;
      if (!from || event.changedTouches.length !== 1) return;
      const dx=event.changedTouches[0].clientX-from.x, dy=event.changedTouches[0].clientY-from.y;
      if(Math.abs(dx)>=50 && Math.abs(dx)>Math.abs(dy)*1.5) onSwipe(dx<0?1:-1);
    },
    onTouchCancel(){start.current=null;}
  };
}
export function useTabSwipe<T>(tabs: readonly T[], active:T, choose:(tab:T)=>void) {
  return useHorizontalSwipe(direction=>{
    const index=tabs.indexOf(active)+direction;
    if(index>=0 && index<tabs.length) choose(tabs[index]);
  });
}
