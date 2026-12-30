#!/usr/bin/env python3
"""Bake the distant overview from the same OSM cells used for 3D close-ups.
Requires Pillow and Node with TypeScript support. App builds use the saved WebPs.
Re-run after scripts/import-islington-geography.py. North is image top.
"""
from PIL import Image,ImageChops,ImageDraw
import json,math,subprocess,sys
from pathlib import Path
PHONE_WIDTH=2048
m=json.load(open('src/data/islington-geography.json'))
west,south,east,north=m['bbox']
park_west,park_south,_,park_north=m['yorkBridge']
minx=(park_west+.115)*6900;maxx=(east+.115)*6900;minz=-(north-51.549)*11100;maxz=-(south-51.549)*11100
ground='#a9b69b'
W=4096;H=round(W*(maxz-minz)/(maxx-minx));im=Image.new('RGB',(W,H),ground);d=ImageDraw.Draw(im)
def pts(p):return [((x-minx)/(maxx-minx)*W,(z-minz)/(maxz-minz)*H) for x,z in p]
cells=[json.load(open('public/'+c['url'])) for c in m['cells']]
pilot=json.load(open('src/scene/highbury-pilot.json'));pilot_ids=set(pilot['buildingIds'])
def footprint(f,fill,outline=None,dx=0,dy=0,wall=None,edge=None,lawn=False):
 # Keep the ground underneath islands, clearings and courtyards. A hole
 # belongs to this polygon only, never erase other features inside it.
 p=[(x+dx,z+dy) for x,z in pts(f['points'])]
 if not f.get('holes') and not wall and not lawn:
  d.polygon(p,fill=fill,outline=outline)
  return
 xs,zs=zip(*p)
 x,z=math.floor(min(xs)),math.floor(min(zs))
 w,h=math.ceil(max(xs))-x+1,math.ceil(max(zs))-z+1
 mask=Image.new('1',(w,h));brush=ImageDraw.Draw(mask)
 brush.polygon([(a-x,b-z) for a,b in p],fill=1)
 for hole in f.get('holes',[]):brush.polygon([(a+dx-x,b+dy-z) for a,b in pts(hole)],fill=0)
 if lawn:
  # Broaden the 3D grass stripes for the distant view. Keep their direction
  # and phase continuous across polygons and clip them to the grass alone.
  fill=Image.new('RGB',mask.size,fill);mower=ImageDraw.Draw(fill)
  for i in range(-((4*x+3*z)%50),4*w+3*h+1,50):
   mower.polygon([(i/4,0),((i+25)/4,0),((i+25-3*h)/4,h),((i-3*h)/4,h)],fill='#73aa6c')
 if wall:
  # Keep both slate and brick within the footprint. The overview remains
  # beneath the 3D streets, where projecting walls would stain the paving.
  im.paste(wall,(x,z,x+w,z+h),mask)
  inset=Image.new('1',mask.size)
  inset.paste(mask,(-1,-2))
  mask=ImageChops.logical_and(mask,inset)
  # A thin sun-facing rim breaks up the largest flat blocks.
  if min(w,h)>=9 and max(w,h)>=16:
   im.paste(edge,(x,z,x+w,z+h),mask)
   inset=Image.new('1',mask.size)
   inset.paste(mask,(1,1))
   mask=ImageChops.logical_and(mask,inset)
 im.paste(fill,(x,z,x+w,z+h),mask)
 if outline:d.polygon(p,outline=outline)

for c in cells:
 for f in c['parks']:footprint(f,'#6da466','#578950',lawn=True)
for c in cells:
 for f in c['water']:footprint(f,'#42a6bd','#35788a')

# Keep streets, roofs and their shadows above the same illustrative planting
# that comes into view at street scale. A front path is often just one pixel.
helper=Path(__file__).with_name('overview-planting.ts')
planting=json.loads(subprocess.check_output(['node','--experimental-strip-types',helper]))
for p in planting['plots']:d.polygon(pts(p),fill='#78a071',outline='#588255')
for p in planting['paving']:d.polygon(pts(p),fill='#bdbda5')
gardens=json.load(open('src/scene/borough-gardens.json'))
for shrubs in gardens.values():
 for x,z in pts(shrubs):d.ellipse((x-1,z-1,x+1,z+1),fill='#53764b')

# Match boroughRoadProfile and the paving margins in buildBoroughTile.
# Finish all pavements before laying asphalt, including across cell edges.
def stroke(p,colour,width):
 pixels=max(1,round(width*W/(maxx-minx)))
 d.line(p,fill=colour,width=pixels,joint='curve')
 radius=(pixels-1)/2
 for x,z in (p[0],p[-1]):d.ellipse((x-radius,z-radius,x+radius,z+radius),fill=colour)

streets=[]
for c in cells:
 for f in c['roads']:
  kind=f['kind'];p=pts(f['points'])
  if kind in ('footway','path','pedestrian','steps','cycleway','bridleway'):
   stroke(p,'#eadecc',.21)
  else:
   main=kind in ('primary','secondary','tertiary','trunk','primary_link','secondary_link')
   width=.75 if main else .32 if kind=='service' else .5
   stroke(p,'#eadecc',width+.28)
   streets.append((width,p))
for width,p in sorted(streets,key=lambda s:s[0]):stroke(p,'#465958' if width==.75 else '#6a7777',width)
for c in cells:
 for f in c['railways']:d.line(pts(f['points']),fill='#606e65',width=max(1,round(.18/(maxx-minx)*W)))
# A shared shadow layer keeps neighbouring roofs intact on dense terraces.
brick=['#b98d70','#cea87e','#bd9071','#dec095'];roofs=['#536a7b','#7b8c97','#5d7787','#969d99']
edges=['#728698','#96a5ae','#7d94a2','#afb3ac']
for c in cells:
 for f in c['buildings']:footprint(f,'#84917c',dx=2,dy=3)
for c in cells:
 for f in c['buildings']:
  if f['id'] in pilot_ids:footprint(f,pilot['roof'],pilot['brick'])
  else:
   tone=abs(f['id'])%4
   footprint(f,roofs[tone],wall=brick[tone],edge=edges[tone])
excluded=set(json.load(open('src/scene/borough-tree-overlaps.json')))
trees=[f['points'][0] for c in cells for f in c['trees'] if f['id'] not in excluded]
crowns=['#809957','#739456','#698e56','#789955']
for x,z in pts(trees+planting['trees']):
 d.ellipse((x-1,z-1,x+3,z+3),fill='#647d57')
 d.ellipse((x-2,z-2,x+2,z+2),fill=crowns[(int(x)^int(z))%4])
 d.ellipse((x-1,z-1,x,z),fill='#92ab67')
for f in m['courts']:d.polygon(pts(f['points']),fill='#4e8b86',outline='#dce4d1')
# Only York Bridge was surveyed west of the main grid. Mask features that
# extend beyond it, including on the small Atlas map without a shader.
join=round(W*(west-park_west)/(east-park_west))
d.rectangle((0,0,join-1,round(H*(north-park_north)/(north-south))-1),fill=ground)
d.rectangle((0,round(H*(north-park_south)/(north-south)),join-1,H-1),fill=ground)
# A bounded architecture pilot must not silently refresh unrelated older map
# pixels. Full source imports still use the normal complete bake above.
if '--highbury-pilot-only' in sys.argv:
 old=Image.open('public/map/islington-overview.png').convert('RGB');mask=Image.new('1',im.size);brush=ImageDraw.Draw(mask)
 if old.size!=im.size:sys.exit('Rebuild the complete overview after changing the survey bounds')
 for c in cells:
  for f in c['buildings']:
   if f['id'] in pilot_ids:brush.polygon(pts(f['points']),fill=1)
 old.paste(im,mask=mask);im=old
im.save('public/map/islington-overview.png',optimize=True)
print(W,H,Path('public/map/islington-overview.png').stat().st_size)
# Keep the PNG for local patches and serve the same pixels in a smaller file.
im.save('public/map/islington-overview.webp',lossless=True,quality=100,method=6)
print(W,H,Path('public/map/islington-overview.webp').stat().st_size)
# Phones get a quarter of the pixels: less to download, a quarter of the GPU memory.
# The extra street contrast compresses less readily. Keep the download under 1.2 MB.
phone=im.resize((PHONE_WIDTH,round(PHONE_WIDTH*H/W)),Image.LANCZOS);phone.save('public/map/islington-overview-phone.webp',quality=60,method=6)
print(phone.size,Path('public/map/islington-overview-phone.webp').stat().st_size)
