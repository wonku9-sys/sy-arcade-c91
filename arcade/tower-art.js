"use strict";

const TowerArt = (() => {
  const sheet = ReferenceArt.sheet("05",1032,563);
  const forest = ReferenceArt.sheet("01",704,384);
  const locations=ReferenceArt.sheet("forest",1672,941);
  const extra=ReferenceArt.sheet("arcade",1672,941);
  const sceneTiles=[
    [locations,[3,3,829,464]],[locations,[3,3,829,464]],[locations,[839,3,827,464]],
    [locations,[839,3,827,464]],[locations,[3,475,829,461]],[extra,[3,3,829,464]],
    [locations,[839,475,827,461]],[extra,[839,3,827,464]]
  ];
  const effects = {
    ice: forest.cut([551,307,59,59])
  };
  const foliage=document.createElement("canvas");
  foliage.width=215;foliage.height=49;
  const brush=foliage.getContext("2d");
  let foliageReady=false;
  function drawFoliage(ctx,_,x,y,w,h){
    if(!foliageReady){
      foliageReady=forest.paint(brush,[472,62,215,49],0,0,215,49);
      if(!foliageReady)return false;
      const mask=brush.createLinearGradient(0,0,0,49);
      mask.addColorStop(0,"#0000");mask.addColorStop(.55,"#000c");mask.addColorStop(1,"#000");
      brush.globalCompositeOperation="destination-in";
      brush.fillStyle=mask;brush.fillRect(0,0,215,49);
      brush.globalCompositeOperation="source-over";
    }
    ctx.drawImage(foliage,x,y,w,h);
    return true;
  }
  const positions = {
    idle:[41,46,82,89], run1:[160,45,113,90], run2:[298,46,130,89],
    jump:[456,19,114,111], climb:[586,13,109,122], throw:[730,40,109,95], hurt:[886,30,108,108],
    beetle:[72,200,110,74], stunned:[246,176,123,96], hedgehog:[427,188,134,84],
    spider:[626,175,99,98], owl:[759,157,247,125],
    cone:[58,321,59,69], gold:[146,319,96,71], acorn:[274,312,68,77],
    wings:[374,321,66,66], frost:[491,322,51,66], magnet:[589,319,68,68],
    lantern:[696,315,66,74], shield:[805,321,58,69], poison:[907,319,71,71],
    wood:[39,449,135,64], rot:[203,452,129,64], vine:[373,422,82,106],
    spring:[500,446,81,72], resin:[616,470,115,46], flag:[778,431,71,90], door:[889,409,98,112]
  };
  const sprites=Object.fromEntries(Object.entries(positions).map(([name,bounds])=>[name,sheet.cut(bounds)]));
  return Object.assign(sprites,{
    ice:effects.ice,
    forest(ctx,camera,height,level,elevation) {
      const [scene,rect]=sceneTiles[level-1];
      const green=level===1||level===2||level===4;
      ReferenceArt.repeat(ctx,forest.paint,[17,51,216,60],camera*.16,790,-24+elevation*.16,height+39,green?.65:.26);
      ReferenceArt.repeat(ctx,scene.paint,rect,camera*.45,1030,-62+elevation*.45,height+88,.94);
      if(green){
        ctx.save();ctx.globalCompositeOperation="screen";
        ReferenceArt.repeat(ctx,forest.paint,[244,51,218,60],camera*.48,930,-48+elevation*.48,height+71,.18);
        ctx.restore();
      }
    },
    shrubs(ctx,camera,height,elevation) {
      ReferenceArt.repeat(ctx,drawFoliage,null,camera*1.14,780,height-102+elevation*.42,102,.63);
    }
  });
})();
