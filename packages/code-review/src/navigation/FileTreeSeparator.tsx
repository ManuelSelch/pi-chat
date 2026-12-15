import { useRef, useState, type KeyboardEvent } from "react";

interface Props {
  controls:string;
  width:number;
  min:number;
  max:number;
  className:string;
  onResize(width:number):void;
}

export function FileTreeSeparator({controls,width,min,max,className,onResize}:Props) {
  const drag=useRef<{pointer:number;x:number;width:number}|null>(null);
  const [dragging,setDragging]=useState(false);
  const resize=(value:number)=>onResize(Math.min(max,Math.max(min,value)));

  function onKeyDown(event:KeyboardEvent<HTMLDivElement>) {
    const step=event.shiftKey ? 32 : 8;
    switch(event.key) {
      case "ArrowLeft": resize(width-step); break;
      case "ArrowRight": resize(width+step); break;
      case "Home": resize(min); break;
      case "End": resize(max); break;
      default: return;
    }
    event.preventDefault();
  }

  return <div role="separator" aria-label="Resize file tree" aria-orientation="vertical" aria-controls={controls}
    aria-valuemin={min} aria-valuemax={max} aria-valuenow={width} aria-valuetext={width+" pixels"} tabIndex={0}
    data-dragging={dragging}
    className={"relative z-10 w-px shrink-0 cursor-col-resize touch-none bg-(--mantine-color-default-border) before:absolute before:inset-y-0 before:-inset-x-1 after:pointer-events-none after:absolute after:inset-y-0 after:-inset-x-px hover:after:bg-(--mantine-color-anchor) focus-visible:after:bg-(--mantine-color-anchor) data-[dragging=true]:after:bg-(--mantine-color-anchor) "+className}
    onKeyDown={onKeyDown}
    onPointerDown={event=>{
      if(event.button!==0 || drag.current) return;
      event.preventDefault();
      event.currentTarget.focus({preventScroll:true});
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current={pointer:event.pointerId,x:event.clientX,width};
      setDragging(true);
    }}
    onPointerMove={event=>{
      const start=drag.current;
      if(start?.pointer!==event.pointerId) return;
      resize(start.width+event.clientX-start.x);
    }}
    onLostPointerCapture={event=>{
      if(drag.current?.pointer!==event.pointerId) return;
      drag.current=null;
      setDragging(false);
    }}/>;
}
