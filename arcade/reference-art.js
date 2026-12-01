"use strict";

const ReferenceArt = (() => {
  function sheet(number, width, height) {
    const image = new Image();
    image.src = /^\d+$/.test(number) ? "시안/" + number + ".jpg" : "backgrounds/" + number + ".jpg";
    function paint(ctx, rect, x, y, w, h) {
      if (!image.naturalWidth) return false;
      const sx = image.naturalWidth / width, sy = image.naturalHeight / height;
      ctx.drawImage(image, rect[0]*sx, rect[1]*sy, rect[2]*sx, rect[3]*sy, x, y, w, h);
      return true;
    }
    function cut(rect, outline) {
      if(location.protocol==="file:"){
        const local=new Image();
        local.src="sprites/"+number+"-"+rect.join("-")+".png";
        return (ctx,x,y,w,h)=>{
          if(!local.naturalWidth)return false;
          ctx.drawImage(local,x,y,w,h);
          return true;
        };
      }
      let sprite;
      return (ctx, x, y, w, h) => {
        if (!image.naturalWidth) return false;
        if (!sprite) {
          sprite = document.createElement("canvas");
          const [rx, ry, sw, sh] = rect;
          sprite.width = sw; sprite.height = sh;
          const buffer = sprite.getContext("2d");
          if (outline) {
            buffer.beginPath();
            outline.forEach(([px, py], i) => i ? buffer.lineTo(px, py) : buffer.moveTo(px, py));
            buffer.closePath();
            buffer.clip();
          }
          paint(buffer, [rx, ry, sw, sh], 0, 0, sw, sh);
          if (!outline) {
            const pixels = buffer.getImageData(0, 0, sw, sh);
            const data = pixels.data, visited = new Uint8Array(sw*sh), queue = [];
            const [r, g, b] = data;
            const add = (px, py) => {
              const i = py*sw+px, offset = i*4;
              if (visited[i]) return;
              visited[i] = 1;
              const distance = Math.hypot(data[offset]-r, data[offset+1]-g, data[offset+2]-b);
              if (distance > 22) return;
              data[offset+3] = Math.round(255 * Math.max(0, (distance-9)/13));
              queue.push(i);
            };
            for (let i=0;i<sw;i++) { add(i,0); add(i,sh-1); }
            for (let i=0;i<sh;i++) { add(0,i); add(sw-1,i); }
            for (let i=0;i<queue.length;i++) {
              const px=queue[i]%sw, py=Math.floor(queue[i]/sw);
              if (px>0) add(px-1,py);
              if (px<sw-1) add(px+1,py);
              if (py>0) add(px,py-1);
              if (py<sh-1) add(px,py+1);
            }
            buffer.putImageData(pixels,0,0);
          }
        }
        ctx.drawImage(sprite,x,y,w,h);
        return true;
      };
    }
    return { paint, cut };
  }
  function repeat(ctx, paint, rect, offset, width, y, height, opacity) {
    const index = Math.floor(offset/width);
    ctx.save();
    ctx.globalAlpha *= opacity;
    const viewport=ctx.canvas.width/ctx.getTransform().a;
    for (let i=index;i*width-offset<viewport;i++) {
      ctx.save();
      ctx.translate(i*width-offset+(i%2?width:0), 0);
      if (i%2) ctx.scale(-1,1);
      paint(ctx,rect,0,y,width,height);
      ctx.restore();
    }
    ctx.restore();
  }
  return { sheet, repeat };
})();
